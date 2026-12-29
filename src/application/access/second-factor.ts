import type { StaffGateway } from "@/application/contracts";
import type { Dependencies, Repositories, StaffSession } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { accountTrail, countTry } from "./credentials";
import { rememberDevice } from "./known-device";
import {
  type AccessDependencies,
  type AccessPolicy,
  forgetOtherDevices,
  refuseIfShared,
  requireStaff,
} from "./sessions";

/** Código do aplicativo ou de recuperação, cada um uma vez só. Chame dentro de `changeAgenda`, que é uma por vez. */
export async function proveSecondFactor(
  { account }: Pick<Repositories, "account">,
  { totp, clock }: Pick<Dependencies, "totp" | "clock">,
  code: string,
): Promise<boolean> {
  const { totpSecret, lastTotpStep } = await account.read();
  if (totpSecret === null) return false;
  const now = clock.now();
  const step = await totp.verify(totpSecret, code, lastTotpStep, now);
  if (step === null) return account.useRecoveryCode(await totp.hashRecoveryCode(code), now);
  await account.update({ lastTotpStep: step, pendingTotpSecret: null });
  return true;
}

/** Folga sobre os 128 da regra, como na entrada: comprida demais é só senha errada. */
const LONGEST_PASSWORD = 1000;

type SecondFactorMethods = Pick<StaffGateway, "beginTotp" | "confirmTotp" | "disableTotp">;

export function createSecondFactorMethods(
  deps: AccessDependencies,
  session: StaffSession,
  policy: AccessPolicy,
): SecondFactorMethods {
  const { unitOfWork, clock, totp } = deps;
  // Ligar é o que a política exige de quem ainda não tem: não pode depender de já ter.
  const requireSetup = () => requireStaff(deps, session, { requireTotp: false });

  return {
    async beginTotp(password) {
      const current = await requireSetup();
      refuseIfShared(policy);
      const counted = await countTry(deps, session);
      if (!counted.ok) return counted;
      const { account: checked, giveBack } = counted.value;
      const trail = accountTrail(deps, session, "second_factor_on");
      const isTheirs = typeof password === "string" && password.length <= LONGEST_PASSWORD;
      if (!isTheirs || !(await deps.passwords.verify(password, checked.passwordHash))) return trail.deny(current.id);
      await giveBack();
      const secret = totp.createSecret();
      const isOff = await unitOfWork.changeAgenda(async ({ account }) => {
        if ((await account.read()).totpSecret !== null) return false;
        await account.update({ pendingTotpSecret: secret });
        return true;
      });
      // Trocar o segredo sem provar o antigo daria o segundo fator a quem achasse a sessão aberta.
      if (!isOff) throw new Error("O segundo fator já está ligado. Desligue antes de ligar outro.");
      return ok({ secret, otpauthUrl: totp.uri(secret) });
    },

    async confirmTotp(code) {
      const current = await requireSetup();
      refuseIfShared(policy);
      const counted = await countTry(deps, session);
      if (!counted.ok) return counted;
      const trail = accountTrail(deps, session, "second_factor_on");
      const recoveryCodes = totp.createRecoveryCodes();
      const hashes = await Promise.all(recoveryCodes.map((recovery) => totp.hashRecoveryCode(recovery)));
      const now = clock.now();
      const confirmed = await unitOfWork.changeAgenda(async (repositories) => {
        const { account } = repositories;
        const { pendingTotpSecret, totpSecret, lastTotpStep } = await account.read();
        // O pendente só some no primeiro uso do código. Até lá, a resposta de "ligar" pode ter se perdido, e com ela os
        // códigos de recuperação: vale até o mesmo código de antes, que ainda não abriu nada.
        const isAgain = totpSecret !== null && totpSecret === pendingTotpSecret;
        if (pendingTotpSecret === null || (totpSecret !== null && !isAgain)) return fail("wrong");
        const lastStep = isAgain && lastTotpStep !== null ? lastTotpStep - 1 : null;
        const step = await totp.verify(pendingTotpSecret, String(code), lastStep, now);
        if (step === null) return fail("wrong");
        await account.update({ totpSecret: pendingTotpSecret, lastTotpStep: step });
        await account.replaceRecoveryCodes(hashes);
        await repositories.audit.append(trail.allowed(current.id));
        return ok(await forgetOtherDevices(repositories, current.id, now));
      });
      if (!confirmed.ok) return trail.deny(current.id);
      await counted.value.giveBack();
      await rememberDevice(session, deps, { bornAt: confirmed.value, own: false });
      return ok({ recoveryCodes });
    },

    async disableTotp(code) {
      const current = await requireStaff(deps, session, policy);
      const counted = await countTry(deps, session);
      if (!counted.ok) return counted;
      const { account: checked, giveBack } = counted.value;
      const trail = accountTrail(deps, session, "second_factor_off");

      const disabled = await unitOfWork.changeAgenda(async (repositories) => {
        if (checked.totpSecret === null) return ok(null);
        if (!(await proveSecondFactor(repositories, deps, String(code)))) return fail("wrong");
        await repositories.account.update({ totpSecret: null, pendingTotpSecret: null, lastTotpStep: null });
        await repositories.account.replaceRecoveryCodes([]);
        await repositories.audit.append(trail.allowed(current.id));
        return ok(await forgetOtherDevices(repositories, current.id, clock.now()));
      });
      if (!disabled.ok) return trail.deny(current.id);
      await giveBack();
      if (disabled.value) await rememberDevice(session, deps, { bornAt: disabled.value, own: false });
      return ok(null);
    },
  };
}
