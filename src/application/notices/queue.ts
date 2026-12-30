import type { NoticeView, StaffGateway } from "@/application/contracts";
import { id as idSchema } from "@/application/shared/schemas";
import type { AppointmentRecord, Dependencies, NoticeRecord } from "@/application/ports";
import { arrangeQueue, COVERED_BY_ANY_MESSAGE } from "@/domain/notices/queue";
import { PATIENT_NOTICE_KINDS, type NoticeKind, type PatientNoticeKind } from "@/domain/notices/types";
import { addDays, instantOf, slotAt } from "@/domain/scheduling/time";

interface OpenPatientNotice extends NoticeRecord {
  kind: PatientNoticeKind;
  status: NoticeView["status"];
}

const FOR_PATIENTS: readonly NoticeKind[] = PATIENT_NOTICE_KINDS;
const isOpenForPatient = (notice: NoticeRecord): notice is OpenPatientNotice =>
  FOR_PATIENTS.includes(notice.kind) && (notice.status === "pending" || notice.status === "prepared");

const toNoticeAppointment = ({
  id,
  patient,
  kind,
  mode,
  day,
  start,
}: AppointmentRecord): NoticeView["appointment"] => ({
  id,
  patient,
  kind,
  mode,
  day,
  start,
});

const DAYS_SHOWN = 3;
const MOST_SHOWN = 20;

export const sending =
  ({
    unitOfWork,
    clock,
    messenger,
  }: Pick<Dependencies, "unitOfWork" | "clock" | "messenger">): StaffGateway["sending"] =>
  async () => {
    if (!messenger) return { mode: "manual", sent: [] };
    const since = instantOf({ day: addDays(slotAt(clock.now()).day, 1 - DAYS_SHOWN), start: 0 });
    const sent = await unitOfWork.run(({ notices }) => notices.sentSince(since));
    return {
      mode: messenger.isSimulated ? "simulated" : "automatic",
      sent: sent.slice(0, MOST_SHOWN).map(({ id, kind, sentAt, appointment }) => ({
        id,
        // `sentSince` só traz os que vão ao paciente.
        kind: kind as PatientNoticeKind,
        sentAt,
        appointment: toNoticeAppointment(appointment),
      })),
    };
  };

export const notices =
  ({ unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">): StaffGateway["notices"] =>
  () =>
    unitOfWork.run(async (repositories) =>
      arrangeQueue((await repositories.notices.openForPatients()).filter(isOpenForPatient), clock.now()).map(
        ({ id, kind, urgency, dueAt, status, attempts, appointment }) => ({
          id,
          kind,
          urgency,
          dueAt,
          status,
          isStuck: status === "pending" && attempts > 0,
          appointment: toNoticeAppointment(appointment),
        }),
      ),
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
