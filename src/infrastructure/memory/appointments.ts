import type {
  AppointmentChange,
  AppointmentRecord,
  AppointmentRepository,
  Change,
  NewPatient,
  PatientRecord,
} from "@/application/ports";
import type { IntakeStatus } from "@/domain/intake/types";
import { fail, ok } from "@/domain/result";
import type { AppointmentStatus, Period, Slot } from "@/domain/scheduling/types";
import { bySlot, newestFirst } from "./order";
import type { AppointmentRow, MemoryState } from "./state";
import { randomIds } from "./system";

const CHANGE_TYPES = {
  confirmed: "reopened",
  cancelled: "cancelled",
  completed: "completed",
  no_show: "no_show",
} as const satisfies Record<AppointmentStatus, AppointmentChange["type"]>;

export const toPatientRecord = ({ id, name, phone }: NewPatient): PatientRecord => ({ id, name, phone });

export const notOver = (moment: Slot) => (row: Slot & Period) =>
  row.day > moment.day || (row.day === moment.day && row.end > moment.start);

export const isConfirmed = (row: AppointmentRow) => row.status === "confirmed";

/** Referência quebrada é defeito de quem chamou, como a chave estrangeira do Postgres. */
export function requireRow<Row extends { id: string }>(rows: Row[], id: string): Row {
  const row = rows.find((candidate) => candidate.id === id);
  if (!row) throw new Error(`Não existe registro ${id}.`);
  return row;
}

export function readAppointment(state: MemoryState, row: AppointmentRow): AppointmentRecord {
  const { patientId, idempotencyKey: _key, movedFrom: _from, comingSequence, ...appointment } = row;
  return {
    ...appointment,
    patient: toPatientRecord(requireRow(state.patients, patientId)),
    intake: intakeStatus(state, row.id),
    saidComing: comingSequence === row.sequence,
  };
}

function intakeStatus({ intakes, drafts }: MemoryState, appointmentId: string): IntakeStatus {
  const belongs = (row: { appointmentId: string }) => row.appointmentId === appointmentId;
  if (intakes.some(belongs)) return "sent";
  return drafts.some(belongs) ? "draft" : "not_started";
}

export function createAppointmentRepository(state: MemoryState): AppointmentRepository {
  const read = (row: AppointmentRow) => readAppointment(state, row);
  const readOrNull = (row: AppointmentRow | undefined) => (row ? read(row) : null);

  const isTaken = (id: string, wanted: Slot & Period) =>
    state.appointments.some(
      (row) =>
        row.id !== id &&
        row.status !== "cancelled" &&
        row.day === wanted.day &&
        row.start < wanted.end &&
        wanted.start < row.end,
    );

  const upcomingOf = (phone: string, moment: Slot) => {
    const owners = new Set(state.patients.filter((patient) => patient.phone === phone).map(({ id }) => id));
    return state.appointments.filter((row) => owners.has(row.patientId) && isConfirmed(row) && notOver(moment)(row));
  };

  const record = (appointmentId: string, type: AppointmentChange["type"], { by, at }: Change) =>
    state.changes.push({ id: randomIds.next(), appointmentId, type, by, at });

  return {
    async add(appointment, change) {
      requireRow(state.patients, appointment.patientId);
      const repeated = state.appointments.some((row) => row.idempotencyKey === appointment.idempotencyKey);
      if (repeated || isTaken(appointment.id, appointment)) return fail("slot_taken");
      const row = {
        ...appointment,
        status: "confirmed",
        cancelledBy: null,
        sequence: 0,
        comingSequence: null,
        createdAt: change.at,
      } as const;
      state.appointments.push(row);
      record(row.id, "booked", change);
      return ok(null);
    },
    async move(id, { day, start, end }, change) {
      const row = requireRow(state.appointments, id);
      if (isTaken(id, { day, start, end })) return fail("slot_taken");
      Object.assign(row, { day, start, end, status: "confirmed", cancelledBy: null, sequence: row.sequence + 1 });
      record(id, "rescheduled", change);
      return ok(null);
    },
    async setStatus(id, status, change) {
      const row = requireRow(state.appointments, id);
      if (status !== "cancelled" && isTaken(id, row)) throw new Error("A hora desta consulta já tem outro dono.");
      const cancelledBy = status === "cancelled" ? change.by : null;
      Object.assign(row, { status, cancelledBy, sequence: row.sequence + 1 });
      record(id, CHANGE_TYPES[status], change);
    },
    find: async (id) => readOrNull(state.appointments.find((row) => row.id === id)),
    // Aqui as transações já entram uma por vez.
    hold: async () => {},
    findByKey: async (key) => readOrNull(state.appointments.find((row) => row.idempotencyKey === key)),
    between: async (from, to) =>
      state.appointments
        .filter((row) => from <= row.day && row.day <= to)
        .sort(bySlot)
        .map(read),
    firstEndingAfter: async (moment) =>
      readOrNull(state.appointments.filter(isConfirmed).filter(notOver(moment)).sort(bySlot)[0]),
    unresolved: async (moment) =>
      state.appointments
        .filter((row) => isConfirmed(row) && !notOver(moment)(row))
        .sort(bySlot)
        .map(read),
    changesSince: async (at) =>
      newestFirst(
        state.changes.filter((change) => change.at >= at),
        (change) => change.at,
      ).map(({ appointmentId, ...change }) => ({
        ...change,
        appointment: read(requireRow(state.appointments, appointmentId)),
      })),
    ofPatient: async (patientId) =>
      state.appointments
        .filter((row) => row.patientId === patientId)
        .sort((a, b) => bySlot(b, a))
        .map(read),
    async markComing(id) {
      const row = requireRow(state.appointments, id);
      row.comingSequence = row.sequence;
    },
    upcomingOf: async (phone, moment) => upcomingOf(phone, moment).sort(bySlot).map(read),
    countUpcoming: async (phone, moment) => upcomingOf(phone, moment).length,
  };
}
