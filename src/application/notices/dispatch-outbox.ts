import type { Dependencies, Links, NoticeRecord } from "@/application/ports";
import { nearChangeMail } from "@/content/notices";
import { MAX_ATTEMPTS, retryAt } from "@/domain/notices/retry";
import { STAFF_NOTICE_KINDS } from "@/domain/notices/types";
import { endsAt } from "@/domain/scheduling/appointment";
import { addMinutes } from "@/domain/scheduling/time";

/** O lote inteiro precisa caber na reserva, mesmo com o servidor de e-mail se arrastando até o limite de tempo. */
const BATCH = 5;
const LEASE_MINUTES = 15;

interface DispatchDependencies extends Pick<Dependencies, "unitOfWork" | "clock" | "mailer"> {
  links: Pick<Links, "staffVisit">;
}

export type DispatchOutcome = "sent" | "postponed" | "failed" | "dismissed";

/**
 * Manda os e-mails ao nutricionista que já venceram. Só pega os tipos dele: mensagem a paciente não passa por aqui.
 * Pode rodar quantas vezes e em quantos lugares for preciso, porque cada aviso é reservado antes de ser enviado.
 * Se o processo cair entre enviar e anotar, o e-mail sai de novo: repetir é melhor que perder um cancelamento.
 */
export async function dispatchOutbox(
  dependencies: DispatchDependencies,
  onError: (error: unknown) => void = () => {},
): Promise<Record<DispatchOutcome, number>> {
  const { unitOfWork, clock } = dependencies;
  const totals = { sent: 0, postponed: 0, failed: 0, dismissed: 0 };
  while (true) {
    const now = clock.now();
    const batch = await unitOfWork.run(({ notices }) =>
      notices.claim({
        kinds: [...STAFF_NOTICE_KINDS],
        now,
        leaseUntil: addMinutes(now, LEASE_MINUTES),
        limit: BATCH,
      }),
    );
    if (batch.length === 0) return totals;
    // Um por vez: servidor de e-mail costuma recusar várias conexões da mesma conta.
    for (const notice of batch) totals[await deliver(dependencies, notice, onError)]++;
  }
}

async function deliver(
  { unitOfWork, clock, mailer, links }: DispatchDependencies,
  { id, attempts, appointment }: NoticeRecord,
  onError: (error: unknown) => void,
): Promise<DispatchOutcome> {
  const settle = (status: "sent" | "failed" | "dismissed") =>
    unitOfWork.run(async ({ notices }) => {
      await notices.setStatus(id, status, clock.now());
      return status;
    });
  if (endsAt(appointment) <= clock.now()) return settle("dismissed");
  // Quem reservou das outras vezes caiu antes de anotar a falha.
  if (attempts > MAX_ATTEMPTS) return settle("failed");

  try {
    await mailer.send(
      nearChangeMail({
        type: appointment.status === "cancelled" ? "cancelled" : appointment.sequence === 0 ? "booked" : "rescheduled",
        day: appointment.day,
        start: appointment.start,
        link: links.staffVisit(appointment.id),
      }),
    );
  } catch (error) {
    onError(error);
    const again = retryAt(attempts, clock.now());
    if (again === null) return settle("failed");
    return unitOfWork.run(async ({ notices }) => {
      await notices.postpone(id, again);
      return "postponed" as const;
    });
  }
  return settle("sent");
}
