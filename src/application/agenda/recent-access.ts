import type { AccessEntry, StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";

const SHOWN = 50;

/** A trilha só guarda ids. O nome do paciente entra aqui, na hora de mostrar. */
export const recentAccess =
  ({ unitOfWork }: Pick<Dependencies, "unitOfWork">): StaffGateway["recentAccess"] =>
  () =>
    unitOfWork.run(async ({ audit, appointments }) => {
      const entries = await audit.recent(SHOWN);
      const visits = new Map<string, AccessEntry["appointment"]>();
      for (const { subject } of entries) {
        if (subject.type !== "appointment" || subject.id === null || visits.has(subject.id)) continue;
        const appointment = await appointments.find(subject.id);
        visits.set(subject.id, appointment && { id: appointment.id, patientName: appointment.patient.name });
      }
      return entries.map(({ id, at, actor, action, outcome, intakeVersion, device, subject }) => ({
        id,
        at,
        actor,
        action,
        outcome,
        intakeVersion,
        device,
        appointment: (subject.id && visits.get(subject.id)) || null,
      }));
    });
