import type {
  Cipher,
  Measurement,
  MeasurementRepository,
  Note,
  NoteRepository,
  PatientRepository,
} from "@/application/ports";
import { fail, ok } from "@/domain/result";
import { isConfirmed, notOver, requireRow, toPatientRecord } from "./appointments";
import { bySlot, oldestFirst } from "./order";
import { openRow, sealRow } from "./sealed-rows";
import type { MeasurementRow, MemoryState, SealedRow } from "./state";

export const createPatientRepository = (state: MemoryState): PatientRepository => ({
  async findOrAdd(patient) {
    const known = state.patients.find((row) => row.key === patient.key);
    if (!known) state.patients.push({ ...patient });
    return toPatientRecord(known ?? patient);
  },
  async update({ id, name, phone, key }) {
    const other = state.patients.find((row) => row.key === key && row.id !== id);
    if (other) return fail("already_exists", { existingId: other.id });
    const row = state.patients.find((patient) => patient.id === id);
    if (row) Object.assign(row, { name, phone, key });
    return ok(null);
  },
  async find(id) {
    const row = state.patients.find((patient) => patient.id === id);
    return row ? toPatientRecord(row) : null;
  },
  samePhone: async (phone) => state.patients.filter((patient) => patient.phone === phone).map(toPatientRecord),
  search: async (text, moment) =>
    state.patients
      .filter((patient) => patient.key.includes(text))
      .toSorted((a, b) => a.name.localeCompare(b.name, "pt-BR"))
      .map((patient) => {
        const visits = state.appointments.filter((row) => row.patientId === patient.id).sort(bySlot);
        const next = visits.filter(isConfirmed).find(notOver(moment));
        return {
          ...toPatientRecord(patient),
          next: next ? { appointmentId: next.id, day: next.day, start: next.start } : null,
          lastVisit: visits.findLast((visit) => visit.status === "completed")?.day ?? null,
        };
      }),
});

const measurementContext = ({ id }: { id: string }) => ({ table: "measurements", id, version: 1 });

export function createMeasurementRepository(state: MemoryState, cipher: Cipher): MeasurementRepository {
  const open = ({ idempotencyKey: _key, ...row }: MeasurementRow) =>
    openRow<Measurement, "value" | "method">(cipher, row, measurementContext(row));

  return {
    async add(measurements, idempotencyKey) {
      const isRepeated = (row: MeasurementRow) =>
        row.idempotencyKey === idempotencyKey && measurements.some(({ patientId }) => patientId === row.patientId);
      state.measurements = state.measurements.filter((row) => !isRepeated(row));
      for (const item of measurements) {
        requireRow(state.patients, item.patientId);
        const row = await sealRow(cipher, item, ["value", "method"], measurementContext(item));
        state.measurements.push({ ...row, idempotencyKey });
      }
    },
    async find(id) {
      const row = state.measurements.find((item) => item.id === id);
      return row ? open(row) : null;
    },
    async remove(id) {
      state.measurements = state.measurements.filter((item) => item.id !== id);
    },
    ofPatient: (patientId) =>
      Promise.all(
        state.measurements
          .filter((item) => item.patientId === patientId)
          .sort(oldestFirst((item) => item.day))
          .map(open),
      ),
  };
}

/** Anotação e combinado têm a mesma forma, cada um na sua lista. */
export function createNoteRepository(
  state: MemoryState,
  cipher: Cipher,
  table: "notes" | "agreements",
): NoteRepository {
  const contextOf = ({ appointmentId, revision }: Pick<Note, "appointmentId" | "revision">) => ({
    table,
    id: appointmentId,
    version: revision,
  });
  const open = (row: SealedRow<Note, "text">) => openRow<Note, "text">(cipher, row, contextOf(row));

  return {
    async find(appointmentId) {
      const row = state[table].find((note) => note.appointmentId === appointmentId);
      return row ? open(row) : null;
    },
    async save(note) {
      requireRow(state.appointments, note.appointmentId);
      // Cifra antes de conferir: entre conferir e gravar não pode haver espera.
      const row = await sealRow(cipher, note, ["text"], contextOf(note));
      const stored = state[table].find(({ appointmentId }) => appointmentId === note.appointmentId);
      if ((stored?.revision ?? 0) !== note.revision - 1) return fail("conflict");
      if (stored) Object.assign(stored, row);
      else state[table].push(row);
      return ok(null);
    },
    ofPatient: (patientId) =>
      Promise.all(
        state[table]
          .filter((note) => requireRow(state.appointments, note.appointmentId).patientId === patientId)
          .map(open),
      ),
  };
}
