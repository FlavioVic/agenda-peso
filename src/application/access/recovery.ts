import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import type { StaffSession } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { accountTrail, countTry } from "./credentials";
import { rememberDevice } from "./known-device";
import { isAcceptablePassword } from "./password-rules";
import {
  type AccessDependencies,
  type AccessPolicy,
  createSession,
  forgetOtherDevices,
  refuseIfShared,
  requireStaff,
} from "./sessions";

const input = z.object({
  code: z.string().max(100),
  next: z.string().max(1000),
  appCode: z.string().max(100).optional(),
});

type RecoveryMethods = Pick<StaffGateway, "createRecoveryCodes" | "recoverPassword">;

/** Senha esquecida: um código guardado no papel troca a senha, sem e-mail e sem ninguém no meio. */
export function createRecoveryMethods(
  deps: AccessDependencies,
  session: StaffSession,
  policy: AccessPolicy,
): RecoveryMethods {
  const { unitOfWork, clock, totp, passwords } = deps;

  return {
    async createRecoveryCodes(password) {
      const current = await requireStaff(deps, session, policy);
      refuseIfShared(policy);
      const counted = await countTry(deps, session);
      if (!counted.ok) return counted;
      const { account: checked, giveBack } = counted.value;
      const trail = accountTrail(deps, session, "recovery_codes_created");
      const typed = z.string().max(1000).safeParse(password);
      if (!typed.success || !(await passwords.verify(typed.data, checked.passwordHash))) return trail.deny(current.id);
      const recoveryCodes = totp.createRecoveryCodes();
      const hashes = await Promise.all(recoveryCodes.map((code) => totp.hashRecoveryCode(code)));
      const outcome = await unitOfWork.changeAgenda(async ({ account, audit }) => {
        const { passwordHash, totpSecret } = await account.read();
        if (totpSecret !== null) return "has_totp";
        if (passwordHash !== checked.passwordHash) return "wrong";
        await account.replaceRecoveryCodes(hashes);
        await audit.append(trail.allowed(current.id));
        return "created";
      });
      // Com o segundo fator ligado os códigos valem por ele: só a senha não pode render oito novos.
      if (outcome === "has_totp") throw new Error("O segundo fator está ligado, e os códigos são os que ele entregou.");
      if (outcome === "wrong") return trail.deny(current.id);
      await giveBack();
      return ok({ recoveryCodes });
    },

    async recoverPassword(request) {
      if (policy.isShared) return fail("wrong", { fieldId: "code" });
      const parsed = input.safeParse(request);
      if (!parsed.success) return fail("wrong", { fieldId: "code" });
      const { code, next, appCode } = parsed.data;
      // Antes de olhar o código: senha nova fraca não gasta tentativa nem código.
      if (!isAcceptablePassword(next)) return fail("weak", { fieldId: "next" });

      const counted = await countTry(deps, session);
      if (!counted.ok) return counted;
      const trail = accountTrail(deps, session, "password_changed");
      const codeHash = await totp.hashRecoveryCode(code);
      const passwordHash = await passwords.hash(next);
      const opened = await createSession(deps, { device: session.origin.device, own: false });
      const now = clock.now();

      // Recusa desfaz tudo: sem o código do aplicativo, o de recuperação continua valendo.
      const changed = await unitOfWork.changeAgenda(async (repositories) => {
        const { account, sessions, audit } = repositories;
        const { totpSecret, lastTotpStep } = await account.read();
        if (!(await account.useRecoveryCode(codeHash, now))) return fail("wrong", { fieldId: "code" });
        if (totpSecret !== null) {
          // O papel vale por uma coisa só. Quem ligou o segundo fator precisa do papel e do celular.
          if (!appCode) return fail("needs_code");
          const step = await totp.verify(totpSecret, appCode, lastTotpStep, now);
          if (step === null) return fail("wrong", { fieldId: "appCode" });
          await account.update({ lastTotpStep: step });
        }
        await account.update({ passwordHash });
        await sessions.add(opened.record);
        await audit.append(trail.allowed(opened.record.id));
        return ok(await forgetOtherDevices(repositories, opened.record.id, now));
      });
      if (!changed.ok) {
        if (changed.error === "needs_code") {
          await counted.value.giveBack();
          return ok("needs_code");
        }
        await trail.deny(null);
        return fail("wrong", changed.fieldId ? { fieldId: changed.fieldId } : {});
      }

      await counted.value.giveBack();
      await session.keep("session", opened.token, opened.record.expiresAt);
      await rememberDevice(session, deps, { bornAt: changed.value, own: false });
      return ok("signed_in");
    },
  };
}
