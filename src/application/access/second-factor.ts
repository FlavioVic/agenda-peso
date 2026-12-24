import type { StaffGateway } from "@/application/contracts";
import type { Dependencies, Repositories, StaffSession } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { countTry } from "./credentials";
import { rememberDevice } from "./known-device";
import { type AccessDependencies, type AccessPolicy, forgetOtherDevices, requireStaff } from "./sessions";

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
  await account.update({ lastTotpStep: step });
  return true;
}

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
    async beginTotp() {
      await requireSetup();
      const secret = totp.createSecret();
      const isOff = await unitOfWork.changeAgenda(async ({ account }) => {
        if ((await account.read()).totpSecret !== null) return false;
        await account.update({ pendingTotpSecret: secret });
        return true;
      });
      // Trocar o segredo sem provar o antigo daria o segundo fator a quem achasse a sessão aberta.
      if (!isOff) throw new Error("O segundo fator já está ligado. Desligue antes de ligar outro.");
      return { secret, otpauthUrl: totp.uri(secret) };
    },

    async confirmTotp(code) {
      const current = await requireSetup();
      const recoveryCodes = totp.createRecoveryCodes();
      const hashes = await Promise.all(recoveryCodes.map((recovery) => totp.hashRecoveryCode(recovery)));
      const now = clock.now();
      const confirmed = await unitOfWork.changeAgenda(async (repositories) => {
        const { account } = repositories;
        const { pendingTotpSecret, totpSecret } = await account.read();
        if (pendingTotpSecret === null || totpSecret !== null) return fail("wrong");
        const step = await totp.verify(pendingTotpSecret, String(code), null, now);
        if (step === null) return fail("wrong");
        await account.update({ totpSecret: pendingTotpSecret, pendingTotpSecret: null, lastTotpStep: step });
        await account.replaceRecoveryCodes(hashes);
        return ok(await forgetOtherDevices(repositories, current.id, now));
      });
      if (!confirmed.ok) return confirmed;
      await rememberDevice(session, deps, { bornAt: confirmed.value, own: false });
      return ok({ recoveryCodes });
    },

    async disableTotp(code) {
      const current = await requireStaff(deps, session, policy);
      const counted = await countTry(deps, session);
      // O contrato não tem "locked" aqui. A hora de voltar vai junto, e a tela diz para esperar.
      if (!counted.ok) return { ...counted, error: "wrong" };
      const { account: checked, giveBack } = counted.value;

      const disabled = await unitOfWork.changeAgenda(async (repositories) => {
        if (checked.totpSecret === null) return ok(null);
        if (!(await proveSecondFactor(repositories, deps, String(code)))) return fail("wrong");
        await repositories.account.update({ totpSecret: null, pendingTotpSecret: null, lastTotpStep: null });
        await repositories.account.replaceRecoveryCodes([]);
        return ok(await forgetOtherDevices(repositories, current.id, clock.now()));
      });
      if (!disabled.ok) return disabled;
      await giveBack();
      if (disabled.value) await rememberDevice(session, deps, { bornAt: disabled.value, own: false });
      return ok(null);
    },
  };
}
