import type { AccessEntry, StaffGateway } from "@/application/contracts";
import type { AuditEntry, Dependencies, Repositories } from "@/application/ports";

const SHOWN = 50;

type Named = Pick<AccessEntry, "appointment" | "patient">;
const NOBODY: Named = { appointment: null, patient: null };

/** A trilha só guarda ids. O nome do paciente entra aqui, na hora de mostrar. */
export const recentAccess =
  ({ unitOfWork }: Pick<Dependencies, "unitOfWork">): StaffGateway["recentAccess"] =>
  () =>
    unitOfWork.run(async (repositories) => {
      const entries = await repositories.audit.recent(SHOWN);
      const named = new Map<string, Named>();
      for (const { subject } of entries) {
        if (subject.id !== null && !named.has(subject.id)) named.set(subject.id, await nameOf(repositories, subject));
      }
      return entries.map(({ id, at, actor, action, outcome, intakeVersion, device, subject }) => ({
        ...{ id, at, actor, action, outcome, intakeVersion, device },
        ...((subject.id && named.get(subject.id)) || NOBODY),
      }));
    });

/** Ficha apagada não volta com nome: a linha fica sem ele. */
async function nameOf({ appointments, patients }: Repositories, { type, id }: AuditEntry["subject"]): Promise<Named> {
  if (id === null || type === "account") return NOBODY;
  const appointment = type === "appointment" ? await appointments.find(id) : null;
  const person = type === "patient" ? await patients.find(id) : appointment?.patient;
  return {
    appointment: appointment && { id: appointment.id, patientName: appointment.patient.name },
    patient: person ? { id: person.id, name: person.name } : null,
  };
}
