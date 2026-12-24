import type { NoticeView, StaffGateway } from "@/application/contracts";
import { id as idSchema } from "@/application/shared/schemas";
import type { Dependencies, NoticeRecord, Repositories } from "@/application/ports";
import { arrangeQueue, COVERED_BY_ANY_MESSAGE } from "@/domain/notices/queue";
import { PATIENT_NOTICE_KINDS, type NoticeKind, type PatientNoticeKind } from "@/domain/notices/types";
import type { Instant } from "@/domain/scheduling/types";

interface OpenPatientNotice extends NoticeRecord {
  kind: PatientNoticeKind;
  status: NoticeView["status"];
}

const FOR_PATIENTS: readonly NoticeKind[] = PATIENT_NOTICE_KINDS;
const isOpenForPatient = (notice: NoticeRecord): notice is OpenPatientNotice =>
  FOR_PATIENTS.includes(notice.kind) && (notice.status === "pending" || notice.status === "prepared");

type NoticeRepositories = Pick<Repositories, "notices">;

const readQueue = async (repositories: NoticeRepositories, now: Instant) =>
  arrangeQueue((await repositories.notices.openForPatients()).filter(isOpenForPatient), now);

/** Quantos avisos a tela mostra como atrasados ou de hoje. */
export async function countDue(repositories: NoticeRepositories, now: Instant): Promise<number> {
  return (await readQueue(repositories, now)).filter(({ urgency }) => urgency !== "later").length;
}

export const notices =
  ({ unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">): StaffGateway["notices"] =>
  () =>
    unitOfWork.run(async (repositories) =>
      (await readQueue(repositories, clock.now())).map(({ id, kind, urgency, dueAt, status, appointment }) => ({
        id,
        kind,
        urgency,
        dueAt,
        status,
        appointment: {
          id: appointment.id,
          patient: appointment.patient,
          kind: appointment.kind,
          mode: appointment.mode,
          day: appointment.day,
          start: appointment.start,
        },
      })),
    );

export const markNotice =
  ({ unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">): StaffGateway["markNotice"] =>
  async (id, status) => {
    // Os dois chegam da rede: id malformado faria o Postgres lançar, e só estes estados a tela pode pedir.
    if (!idSchema.safeParse(id).success || (status !== "sent" && status !== "dismissed")) return;
    await unitOfWork.run(async (repositories) => {
      const notice = await repositories.notices.find(id);
      // Outra aba já resolveu, ou o fato mudou enquanto a pessoa estava no WhatsApp.
      if (!notice || !isOpenForPatient(notice)) return;
      const now = clock.now();
      await repositories.notices.setStatus(id, status, now);
      await repositories.notices.dismissOpen(notice.appointment.id, [...COVERED_BY_ANY_MESSAGE], now);
    });
  };
