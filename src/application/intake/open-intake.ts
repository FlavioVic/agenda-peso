import type { PatientError } from "@/application/contracts";
import { type LinkedVisit, findLinkedVisit, isDeviceUnlocked } from "@/application/booking/linked-visit";
import { isIntakeOpen } from "@/application/booking/patient-appointment";
import type { Dependencies, Draft, IntakeVersion, PatientSession, Repositories } from "@/application/ports";
import type { IntakeContext } from "@/domain/intake/types";
import { fail, ok, type Result } from "@/domain/result";
import { slotAt } from "@/domain/scheduling/time";
import type { Instant, Mode } from "@/domain/scheduling/types";

/** O link abre a consulta; as respostas só abrem no aparelho liberado e até a hora de começar. */
export async function openIntake(
  repositories: Repositories,
  deps: Pick<Dependencies, "tokens" | "clock">,
  session: PatientSession,
): Promise<Result<LinkedVisit, PatientError<"intake">>> {
  const linked = await findLinkedVisit(repositories, deps, session);
  if (!linked) return fail("not_found");
  if (!isIntakeOpen(linked.appointment, deps.clock.now())) return fail("closed");
  return (await isDeviceUnlocked(repositories, deps, session, linked.link)) ? ok(linked) : fail("needs_unlock");
}

export const contextOf = ({ mode }: { mode: Mode }, now: Instant): IntakeContext => ({ mode, today: slotAt(now).day });

export interface StoredIntake {
  latest: IntakeVersion | null;
  draft: Draft | null;
  /** O número que a tela devolve ao gravar. */
  revision: number;
}

/**
 * O rascunho some no envio, e a revisão dele volta a zero. Cada envio abre uma faixa nova de números, para o aparelho
 * que ainda está na versão anterior não passar por atual e apagar a correção do outro.
 */
const DRAFTS_PER_VERSION = 1_000_000;

export async function readStored(
  { intakes, drafts }: Pick<Repositories, "intakes" | "drafts">,
  appointmentId: string,
): Promise<StoredIntake> {
  const [latest = null] = await intakes.ofAppointment(appointmentId);
  const draft = await drafts.find(appointmentId);
  return { latest, draft, revision: (latest?.version ?? 0) * DRAFTS_PER_VERSION + (draft?.revision ?? 0) };
}
