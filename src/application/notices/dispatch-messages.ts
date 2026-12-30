import { issueLink } from "@/application/access/links";
import type { Dependencies, Messenger, NoticeRecord, PatientMessage } from "@/application/ports";
import { readyToSend, type WaitingNotice } from "@/domain/notices/automatic";
import { COVERED_BY_ANY_MESSAGE, makesSense } from "@/domain/notices/queue";
import { MAX_ATTEMPTS, retryAt } from "@/domain/notices/retry";
import { firstName } from "@/domain/patient/name";
import { addMinutes } from "@/domain/scheduling/time";
import type { DispatchOutcome } from "./dispatch-outbox";

/** O lote inteiro precisa caber na reserva, mesmo com o WhatsApp demorando até o limite de tempo. */
const BATCH = 5;
const LEASE_MINUTES = 15;

type DispatchDependencies = Pick<Dependencies, "unitOfWork" | "clock" | "tokens" | "links" | "messenger">;
type Reserved = NoticeRecord & Pick<PatientMessage, "kind">;

/**
 * Manda ao paciente o que já é hora de mandar. Sem `messenger` não faz nada, e a fila continua sendo do nutricionista.
 *
 * Pode rodar quantas vezes e em quantos lugares for preciso, porque cada aviso é reservado antes de sair. Se o processo
 * cair entre enviar e anotar, a mensagem vai de novo: lembrete repetido incomoda menos que lembrete que não veio.
 */
export async function dispatchMessages(
  deps: DispatchDependencies,
  onError: (error: unknown) => void = () => {},
): Promise<Record<DispatchOutcome, number>> {
  const totals = { sent: 0, postponed: 0, failed: 0, dismissed: 0 };
  const { messenger } = deps;
  if (!messenger) return totals;
  while (true) {
    const batch = await reserve(deps);
    if (batch.length === 0) return totals;
    for (const notice of batch) totals[await deliver(deps, messenger, notice, onError)]++;
  }
}

/** Pela fila da agenda: escolher uma mensagem por consulta e reservá-la precisa ser um passo só. */
const reserve = ({ unitOfWork, clock }: DispatchDependencies) =>
  unitOfWork.changeAgenda(async ({ notices }) => {
    const now = clock.now();
    const open = (await notices.openForPatients()) as (NoticeRecord & WaitingNotice)[];
    const ready = readyToSend(open, now).slice(0, BATCH);
    const options = { now, leaseUntil: addMinutes(now, LEASE_MINUTES) };
    return (await notices.reserve(
      ready.map(({ id }) => id),
      options,
    )) as Reserved[];
  });

async function deliver(
  deps: DispatchDependencies,
  messenger: Messenger,
  { id, attempts }: Reserved,
  onError: (error: unknown) => void,
): Promise<DispatchOutcome> {
  const { unitOfWork, clock } = deps;
  const message = await writeMessage(deps, id);
  if (!message) return "dismissed";
  try {
    await messenger.send(message);
  } catch (error) {
    onError(error);
    const now = clock.now();
    const again = attempts < MAX_ATTEMPTS ? retryAt(attempts, now) : null;
    // Desistir aqui é devolver para a pessoa: o aviso continua na fila dela, dizendo que não saiu sozinho.
    await unitOfWork.run(({ notices }) => notices.postpone(id, again ?? now));
    return again ? "postponed" : "failed";
  }
  await unitOfWork.run(async ({ notices }) => {
    const now = clock.now();
    await notices.setStatus(id, "sent", now);
    await notices.dismissOpen(message.appointmentId, [...COVERED_BY_ANY_MESSAGE], now);
  });
  return "sent";
}

/** Lê tudo de novo: entre a reserva e a vez dele, a consulta pode ter mudado. Nulo quando a mensagem não vale mais. */
const writeMessage = (deps: DispatchDependencies, noticeId: string): Promise<PatientMessage | null> =>
  deps.unitOfWork.changeAgenda(async (repositories) => {
    const notice = (await repositories.notices.find(noticeId)) as Reserved | null;
    if (notice?.status !== "pending") return null;
    const { kind, appointment } = notice;
    const now = deps.clock.now();
    if (!makesSense(kind, appointment, now) || !appointment.patient.phone) {
      await repositories.notices.setStatus(noticeId, "dismissed", now);
      return null;
    }
    const { token } = await issueLink(repositories, deps, appointment, "notice");
    return {
      noticeId,
      appointmentId: appointment.id,
      kind,
      phone: appointment.patient.phone,
      patientFirstName: firstName(appointment.patient.name),
      professionalName: (await repositories.settings.read()).practice.professionalName,
      day: appointment.day,
      start: appointment.start,
      link: deps.links.privateLink(token),
    };
  });

/** O WhatsApp aceitou e depois avisou que não entregou. Volta para a fila, e tenta de novo enquanto houver tentativa. */
export async function reopenUndelivered(
  { unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">,
  noticeId: string,
): Promise<void> {
  await unitOfWork.changeAgenda(async ({ notices }) => {
    const notice = await notices.find(noticeId);
    if (notice?.status !== "sent") return;
    const now = clock.now();
    await notices.setStatus(noticeId, "pending", now);
    await notices.postpone(noticeId, retryAt(notice.attempts, now) ?? now);
  });
}
