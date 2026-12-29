import type { Account, Dependencies, StaffSession } from "@/application/ports";
import { trailEntry } from "./trail";
import type { AuditAction } from "@/domain/audit";
import { type Failure, fail, ok, type Result } from "@/domain/result";
import { type KnownDevice, readKnownDevice } from "./known-device";
import { attempt, type Counter } from "@/application/shared/limits";
import type { AccessDependencies } from "./sessions";

/** Uma tentativa que já entrou na conta. `giveBack` a devolve quando dá certo. */
export interface CountedTry {
  account: Account;
  known: KnownDevice | null;
  giveBack: () => Promise<void>;
}

/**
 * Senha, código e código de recuperação somam nos mesmos contadores. O aparelho que já entrou tem o dele, e ninguém de
 * fora consegue travá-lo. Entre os que nunca entraram, quem erra trava o próprio endereço; e há um teto por hora para
 * todos juntos, de propósito: com muitos endereços daria para adivinhar a senha aos poucos. O preço é que um ataque
 * desses segura também o dono, se ele estiver num aparelho novo.
 */
export async function countTry(
  { unitOfWork, clock, limiter }: Pick<Dependencies, "unitOfWork" | "clock" | "limiter">,
  session: StaffSession,
): Promise<Result<CountedTry, "locked">> {
  const account = await unitOfWork.run((repositories) => repositories.account.read());
  const known = await readKnownDevice(session, account, clock.now());
  const counters: Counter[] = known
    ? [["signInKnown", known.id]]
    : [
        ["signIn", session.origin.address],
        ["signInAll", "unknown"],
      ];
  const turn = await attempt(limiter, counters);
  return turn.allowed ? ok({ account, known, giveBack: turn.giveBack }) : fail("locked", { retryAt: turn.retryAt });
}

/** Linhas da trilha sobre a própria conta. A trava vem antes, então ninguém enche a trilha errando de propósito. */
export function accountTrail(
  deps: Pick<AccessDependencies, "unitOfWork" | "ids" | "clock">,
  session: StaffSession,
  action: Extract<
    AuditAction,
    "signed_in" | "password_changed" | "recovery_codes_created" | "second_factor_on" | "second_factor_off"
  >,
) {
  const entry = (outcome: "ok" | "denied", sessionId: string | null) =>
    trailEntry(
      deps,
      { actor: "professional", sessionId, requestId: session.origin.requestId },
      { action, subject: { type: "account", id: null }, outcome },
    );
  return {
    allowed: (sessionId: string) => entry("ok", sessionId),
    /** Em transação própria: a recusa desfaz a outra. */
    async deny(sessionId: string | null): Promise<Failure<"wrong">> {
      await deps.unitOfWork.run(({ audit }) => audit.append(entry("denied", sessionId)));
      return fail("wrong");
    },
  };
}
