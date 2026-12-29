import { AccessDenied, type AccessPolicy, createAccessUseCases } from "@/application/access";
import type { StaffSession } from "@/application/ports";
import { decodeBase32 } from "@/infrastructure/security/base32";
import { codeAt } from "@/infrastructure/security/totp";
import { PASSWORD, type World } from "./world";

export const OPEN: AccessPolicy = { requireTotp: false };
/** A vitrine: todo mundo entra com a mesma senha. */
export const SHARED: AccessPolicy = { requireTotp: false, isShared: true };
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
export async function turnTotpOn(world: World, staff: Staff, password = PASSWORD) {
  const begun = await staff.beginTotp(password);
  if (!begun.ok) throw new Error("A senha para ligar o código não foi aceita.");
  const { secret } = begun.value;
  const confirmed = await staff.confirmTotp(codeFrom(secret, world.clock.now()));
  if (!confirmed.ok) throw new Error("O código de ligar não foi aceito.");
  world.clock.advance(30_000);
  return { secret, recoveryCodes: confirmed.value.recoveryCodes, code: () => codeFrom(secret, world.clock.now()) };
}

/** Outro pedido passa na frente, uma vez, enquanto a senha ainda está sendo conferida. */
export function duringNextCheck(world: World, interrupt: () => Promise<unknown>): void {
  const { passwords } = world.deps;
  const verify = async (password: string, hash: string | null) => {
    world.deps.passwords.verify = passwords.verify;
    await interrupt();
    return passwords.verify(password, hash);
  };
  world.deps.passwords = { ...passwords, verify };
}

/** "passou", ou por que a porta não abriu. */
export const denial = async (work: Promise<unknown>) =>
  work.then(
    () => "passou",
    (error: unknown) => (error instanceof AccessDenied ? error.reason : error),
  );
