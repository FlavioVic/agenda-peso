import type { Dependencies } from "@/application/ports";
import { trailEntry } from "@/application/shared/trail";
import { fail, ok, type Result } from "@/domain/result";
import { isAcceptablePassword } from "./password-rules";
import { forgetOtherDevices } from "./sessions";

type Tools = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "passwords">;

/** Senha esquecida. Quem mantém o sistema roda por script: um "esqueci" por e-mail seria outra porta para tudo. */
export async function resetPassword(
  { unitOfWork, clock, ids, passwords }: Tools,
  { password, removeSecondFactor }: { password: string; removeSecondFactor: boolean },
): Promise<Result<null, "weak">> {
  if (!isAcceptablePassword(password)) return fail("weak");
  const passwordHash = await passwords.hash(password);
  await unitOfWork.changeAgenda(async (repositories) => {
    const { account, audit } = repositories;
    await account.update({ passwordHash });
    if (removeSecondFactor) {
      await account.update({ totpSecret: null, pendingTotpSecret: null, lastTotpStep: null });
      await account.replaceRecoveryCodes([]);
    }
    // Não há sessão para poupar: um id que não é de nenhuma encerra todas.
    await forgetOtherDevices(repositories, ids.next(), clock.now());
    const reader = { actor: "system", sessionId: null, requestId: "reset-password" } as const;
    await audit.append(
      trailEntry({ ids, clock }, reader, { action: "password_changed", subject: { type: "account", id: null } }),
    );
  });
  return ok(null);
}
