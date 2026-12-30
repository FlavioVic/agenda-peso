import type { PatientFootprint, PatientRepository } from "@/application/ports";
import { toPatientRecord } from "./appointments";
import type { MemoryState, PatientRow } from "./state";

/** O que se faz com uma ficha inteira: juntar, separar, copiar e apagar. */
export function createWholeRecord(
  state: MemoryState,
): Pick<PatientRepository, "joinedTo" | "join" | "separate" | "footprint" | "erase"> {
  const joinedTo = (id: string) => state.patients.filter((row) => row.mergedInto === id);
  const peopleOf = (id: string) => new Set([id, ...joinedTo(id).map((row) => row.id)]);
  const visitsOf = (people: Set<string>) =>
    new Set(state.appointments.filter((row) => people.has(row.patientId)).map((row) => row.id));

  return {
    joinedTo: async (id) => joinedTo(id).map(toPatientRecord),
    async join(id, into) {
      for (const row of state.patients) if (row.id === id || row.mergedInto === id) row.mergedInto = into;
      for (const row of [...state.appointments, ...state.measurements])
        if (row.patientId === id) Object.assign(row, { patientId: into, movedFrom: row.movedFrom ?? id });
    },
    async separate(id) {
      for (const row of [...state.appointments, ...state.measurements])
        if (row.movedFrom === id) Object.assign(row, { patientId: id, movedFrom: null });
      for (const row of state.patients) if (row.id === id) row.mergedInto = null;
    },
    async footprint(id): Promise<PatientFootprint> {
      const people = peopleOf(id);
      const visits = visitsOf(people);
      const isTheirs = (row: { appointmentId: string }) => visits.has(row.appointmentId);
      return {
        changes: state.changes
          .filter(isTheirs)
          .map(({ appointmentId, type, by, at }) => ({ appointmentId, type, by, at })),
        consents: state.consents.filter(isTheirs),
        links: state.tokens.filter(isTheirs).map(({ hash: _, linkHash: __, ...link }) => link),
        notices: state.notices.filter(isTheirs).map(({ appointmentId, kind, dueAt, status, statusAt }) => ({
          appointmentId,
          kind,
          dueAt,
          status,
          statusAt,
        })),
        accesses: state.audit.flatMap(({ subject, at, action, actor, intakeVersion, outcome }) => {
          const known = subject.type === "patient" ? people : visits;
          if (subject.type === "account" || !subject.id || !known.has(subject.id)) return [];
          return [{ at, action, actor, intakeVersion, outcome, subjectId: subject.id }];
        }),
      };
    },
    /** Quem confere o prontuário é o caso de uso. No Postgres, a função do banco confere de novo. */
    async erase(id) {
      const people = peopleOf(id);
      const visits = visitsOf(people);
      const isOther = (row: { appointmentId: string }) => !visits.has(row.appointmentId);
      state.intakes = state.intakes.filter(isOther);
      state.summaries = state.summaries.filter(isOther);
      state.drafts = state.drafts.filter(isOther);
      state.consents = state.consents.filter(isOther);
      state.notes = state.notes.filter(isOther);
      state.agreements = state.agreements.filter(isOther);
      state.tokens = state.tokens.filter(isOther);
      state.notices = state.notices.filter(isOther);
      state.measurements = state.measurements.filter((row) => !people.has(row.patientId));
      for (const row of state.appointments) {
        if (!visits.has(row.id) || row.status !== "confirmed") continue;
        Object.assign(row, { status: "cancelled", cancelledBy: "professional", sequence: row.sequence + 1 });
      }
      for (const row of state.patients) if (people.has(row.id)) forget(row);
      return "erased";
    },
  };
}

/** A linha fica, para a agenda antiga continuar inteira, sem dizer de quem era. */
const forget = (row: PatientRow) =>
  Object.assign(row, { name: "Cadastro apagado", phone: "", key: `erased:${row.id}`, erased: true });
