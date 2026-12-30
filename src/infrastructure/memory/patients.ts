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
import { createWholeRecord } from "./whole-record";
import { bySlot, oldestFirst } from "./order";
import { openRow, sealRow } from "./sealed-rows";
import type { MeasurementRow, MemoryState, SealedRow } from "./state";

export function createPatientRepository(state: MemoryState): PatientRepository {
  const known = () => state.patients.filter((row) => !row.erased);
  /** A que foi juntada em outra só serve para reconhecer quem volta. */
  const shown = () => known().filter((row) => !row.mergedInto);
  const find = (id: string) => shown().find((patient) => patient.id === id);

  return {
    ...createWholeRecord(state),
    async findOrAdd(patient) {
      const row = known().find(({ key }) => key === patient.key);
      if (!row) state.patients.push({ ...patient });
      return toPatientRecord((row?.mergedInto && find(row.mergedInto)) || row || patient);
    },
    async update({ id, name, phone, key }) {
      const row = find(id);
      const other = known().find((patient) => patient.key === key && patient.id !== id);
      if (other && other.mergedInto !== id) return fail("already_exists", { existingId: other.mergedInto ?? other.id });
      // Era o nome de uma ficha juntada nesta: ela fica com o antigo.
      if (row && other) Object.assign(other, { name: row.name, phone: row.phone, key: row.key });
      if (row) Object.assign(row, { name, phone, key });
      return ok(null);
    },
    async find(id) {
      const row = find(id);
      return row ? toPatientRecord(row) : null;
    },
    async noteCall(id, at) {
      const row = find(id);
      if (row) row.calledAt = at;
    },
    lastCall: async (id) => find(id)?.calledAt ?? null,
    samePhone: async (phone) =>
      shown()
        .filter((patient) => patient.phone === phone)
        .map(toPatientRecord),
    search: async (text, moment) =>
      shown()
        .filter((patient) => patient.key.includes(text))
        .toSorted((a, b) => a.name.localeCompare(b.name, "pt-BR"))
        .map((patient) => {
          const visits = state.appointments.filter((row) => row.patientId === patient.id).sort(bySlot);
          const next = visits.filter(isConfirmed).find(notOver(moment));
          return {
            ...toPatientRecord(patient),
            next: next ? { appointmentId: next.id, day: next.day, start: next.start } : null,
            lastVisit: visits.findLast((visit) => visit.status === "completed")?.day ?? null,
            calledAt: patient.calledAt ?? null,
          };
        }),
  };
}

const measurementContext = ({ id }: { id: string }) => ({ table: "measurements", id, version: 1 });

export function createMeasurementRepository(state: MemoryState, cipher: Cipher): MeasurementRepository {
  const open = ({ idempotencyKey: _key, movedFrom: _from, ...row }: MeasurementRow) =>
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
