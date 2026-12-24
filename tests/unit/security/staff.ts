import { AccessDenied, type AccessPolicy, createAccessUseCases } from "@/application/access";
import type { StaffSession } from "@/application/ports";
import { decodeBase32 } from "@/infrastructure/security/base32";
import { codeAt } from "@/infrastructure/security/totp";
import { PASSWORD, type World } from "./world";

export const OPEN: AccessPolicy = { requireTotp: false };
export const STRICT: AccessPolicy = { requireTotp: true };

/** O código que o aplicativo mostraria agora. */
export const codeFrom = (secret: string, now: string) =>
  codeAt(decodeBase32(secret), Math.floor(Date.parse(now) / 30_000));

export function openStaff(
  world: World,
  name: string,
  { address, policy = OPEN }: { address?: string; policy?: AccessPolicy } = {},
) {
  const session: StaffSession = world.device(name, address);
  const access = createAccessUseCases(world.deps, session, policy);
  const enter = ({
    password = PASSWORD,
    code,
    own = false,
  }: { password?: string; code?: string; own?: boolean } = {}) =>
    access.signIn({ password, trustDevice: own, ...(code !== undefined && { code }) });
  const isIn = () =>
    access.security().then(
      () => true,
      () => false,
    );
  return { ...access, session, enter, isIn };
}

export type Staff = ReturnType<typeof openStaff>;

/** Entra e liga o segundo fator. Avança 30 s para o próximo código já ser outro. */
export async function turnTotpOn(world: World, staff: Staff) {
  const { secret } = await staff.beginTotp();
  const confirmed = await staff.confirmTotp(codeFrom(secret, world.clock.now()));
  if (!confirmed.ok) throw new Error("O código de ligar não foi aceito.");
  world.clock.advance(30_000);
  return { secret, recoveryCodes: confirmed.value.recoveryCodes, code: () => codeFrom(secret, world.clock.now()) };
}

/** "passou", ou por que a porta não abriu. */
export const denial = async (work: Promise<unknown>) =>
  work.then(
    () => "passou",
    (error: unknown) => (error instanceof AccessDenied ? error.reason : error),
  );
