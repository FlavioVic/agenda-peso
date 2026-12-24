import type { Account, Dependencies, StaffSession } from "@/application/ports";
import { addMinutes } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";

const DAYS_KNOWN = 90;

/** Aparelho que já entrou. Quem guarda é ele, num valor assinado que não consegue mudar. */
export interface KnownDevice {
  id: string;
  /** Última vez em que este aparelho provou senha e código. Usar não renova. */
  bornAt: Instant;
  /** "Este aparelho é só meu". */
  own: boolean;
}

const FORMAT = /^([\w-]{1,64})\.(\d{1,15})\.([01])$/;

const knownUntil = (bornAt: Instant) => addMinutes(bornAt, DAYS_KNOWN * 24 * 60);

/** Nulo é aparelho desconhecido: nunca entrou, passou dos 90 dias ou nasceu antes de alguém zerar todos. */
export async function readKnownDevice(
  session: StaffSession,
  { devicesValidFrom }: Pick<Account, "devicesValidFrom">,
  now: Instant,
): Promise<KnownDevice | null> {
  const [, id, born, own] = FORMAT.exec((await session.read()).knownDevice ?? "") ?? [];
  if (!id) return null;
  const bornAt = new Date(Number(born)).toISOString();
  return bornAt >= devicesValidFrom && now < knownUntil(bornAt) ? { id, bornAt, own: own === "1" } : null;
}

/** O número é novo a cada vez: quem copiou o anterior não gasta as tentativas do dono. */
export async function rememberDevice(
  session: StaffSession,
  { ids }: Pick<Dependencies, "ids">,
  { bornAt, own }: Omit<KnownDevice, "id">,
): Promise<void> {
  const value = `${ids.next()}.${Date.parse(bornAt)}.${own ? 1 : 0}`;
  await session.keep("knownDevice", value, knownUntil(bornAt));
}
