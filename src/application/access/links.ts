import type { AccessToken, AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { addMinutes, instantOf } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";

const HOURS_AFTER_VISIT = 168;
/** Com algo combinado, a pessoa volta para reler: até perto do retorno, que quase nunca passa disso. */
const HOURS_WITH_AGREEMENT = 90 * 24;
const MAX_ACTIVE_LINKS = 5;
/** `active` a partir daqui devolve também os que já venceram. */
const BEFORE_ANY_LINK: Instant = "1970-01-01T00:00:00.000Z";

/** O segredo em claro. Só existe até chegar ao aparelho: depois disso, ninguém o vê de novo. */
export interface IssuedToken {
  token: string;
  hash: string;
  expiresAt: Instant;
}

type Tokens = Pick<Repositories, "tokens">;
type TokensAndAgreements = Pick<Repositories, "tokens" | "agreements">;
type Tools = Pick<Dependencies, "tokens" | "clock">;
type Visit = Pick<AppointmentRecord, "id" | "day" | "start" | "end">;

/**
 * Até quando cada coisa abre. Na hora da consulta as respostas fecham para o paciente, e o aparelho liberado fecha junto.
 * Se algo ficou combinado, os dois duram mais: é o que a pessoa lê depois.
 */
export async function expiriesOf(
  { agreements }: Pick<Repositories, "agreements">,
  { id, day, start, end }: Visit,
): Promise<Record<AccessToken["use"], Instant>> {
  const over = instantOf({ day, start: end });
  if ((await agreements.find(id))?.text) {
    const until = addMinutes(over, HOURS_WITH_AGREEMENT * 60);
    return { link: until, unlock: until };
  }
  return { link: addMinutes(over, HOURS_AFTER_VISIT * 60), unlock: instantOf({ day, start }) };
}

/** Soma um link aos que já existem. O lembrete não pode derrubar quem está respondendo. */
export async function issueLink(
  { tokens, agreements }: TokensAndAgreements,
  deps: Tools,
  appointment: Visit,
  createdBy: AccessToken["createdBy"],
): Promise<IssuedToken> {
  const now = deps.clock.now();
  const links = (await tokens.active(appointment.id, now)).filter(({ use }) => use === "link");
  // Passou do teto, sai o mais velho criado por aviso. O de quem marcou é o último a cair.
  const byAge = [...links.filter(isFromNotice), ...links.filter((link) => !isFromNotice(link))];
  const excess = byAge.slice(0, Math.max(0, links.length - MAX_ACTIVE_LINKS + 1));
  await tokens.revoke(hashesOf(excess), now);

  const issued = await createToken(deps, (await expiriesOf({ agreements }, appointment)).link);
  await tokens.add({
    hash: issued.hash,
    appointmentId: appointment.id,
    use: "link",
    linkHash: null,
    createdBy,
    createdAt: now,
    expiresAt: issued.expiresAt,
  });
  return issued;
}

const isFromNotice = ({ createdBy }: AccessToken) => createdBy === "notice";

const hashesOf = (tokens: AccessToken[]) => tokens.map(({ hash }) => hash);

/** Cancela todos os links e aparelhos liberados da consulta. */
export async function revokeLinks({ tokens }: Tokens, { clock }: Tools, appointmentId: string): Promise<void> {
  const now = clock.now();
  await tokens.revoke(hashesOf(await tokens.active(appointmentId, now)), now);
}

/** A consulta mudou de hora, ou ganhou um combinado: o que ainda vale fica com o prazo novo. O que venceu não volta. */
export async function adjustLinks(
  { tokens, agreements }: TokensAndAgreements,
  { clock }: Tools,
  appointment: Visit,
): Promise<void> {
  const now = clock.now();
  // `setExpiry` alcança tudo o que não foi cancelado. Sem cancelar antes os vencidos, um link perdido num celular
  // vendido voltaria a abrir no dia em que a consulta fosse remarcada.
  const notRevoked = await tokens.active(appointment.id, BEFORE_ANY_LINK);
  await tokens.revoke(hashesOf(notRevoked.filter(({ expiresAt }) => expiresAt <= now)), now);
  const { link, unlock } = await expiriesOf({ agreements }, appointment);
  await tokens.setExpiry(appointment.id, "link", link);
  await tokens.setExpiry(appointment.id, "unlock", unlock);
}

/** Nulo quando não há token, ou quando ele está errado, vencido, cancelado ou é de outro uso. Não diz qual. */
export async function findLink({ tokens }: Tokens, deps: Tools, token: string | null): Promise<AccessToken | null> {
  if (!token) return null;
  const found = await tokens.find(await deps.tokens.hash(token), deps.clock.now());
  return found?.use === "link" ? found : null;
}

export async function createToken(deps: Tools, expiresAt: Instant): Promise<IssuedToken> {
  const token = deps.tokens.create();
  return { token, hash: await deps.tokens.hash(token), expiresAt };
}
