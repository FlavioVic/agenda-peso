import type {
  AccessToken,
  AuditEntry,
  Change,
  NewAppointment,
  NewNotice,
  NewPatient,
  Repositories,
  StaffSessionRecord,
  UnitOfWork,
} from "@/application/ports";
import type { Actor } from "@/domain/audit";

/** Um consultório recém-criado: sem paciente, sem consulta, sem bloqueio, com a configuração inicial. */
export type OpenPractice = () => Promise<UnitOfWork>;

/** Tudo é sorteado: no Postgres os casos dividem o banco, e um id não pode esbarrar no do vizinho. */
export const uuid = () => crypto.randomUUID();
export const digest = () => `${uuid()}${uuid()}`.replaceAll("-", "");

export const DAY = "2027-03-15";
export const NEXT_DAY = "2027-03-16";
export const at = (time: string, day = DAY) => `${day}T${time}:00.000Z`;
export const change = (time: string, by: Actor = "patient"): Change => ({ by, at: at(time) });

export function patient(name = "Ana Prado", phone = "11900000001"): NewPatient {
  return { id: uuid(), name, phone, key: `${phone}:${name.toLowerCase()}`, createdAt: at("08:00") };
}

export function appointment(patientId: string, changes: Partial<NewAppointment> = {}): NewAppointment {
  const base = { id: uuid(), patientId, kind: "first", mode: "in_person", day: DAY, start: 600, end: 660 } as const;
  return { ...base, idempotencyKey: uuid(), ...changes };
}

/** Cadastro e consulta já gravados, que é de onde quase todo caso parte. */
export async function book(
  repositories: Repositories,
  changes: Partial<NewAppointment> = {},
  owner: NewPatient = patient(),
): Promise<NewAppointment> {
  const { id } = await repositories.patients.findOrAdd(owner);
  const booked = appointment(id, changes);
  const result = await repositories.appointments.add(booked, change("08:00"));
  if (!result.ok) throw new Error("O exemplo não conseguiu marcar.");
  return booked;
}

export const link = (appointmentId: string, changes: Partial<AccessToken> = {}): AccessToken => ({
  hash: digest(),
  appointmentId,
  use: "link",
  linkHash: null,
  createdBy: "booking",
  createdAt: at("08:00"),
  expiresAt: at("12:00"),
  ...changes,
});

export const notice = (appointmentId: string, changes: Partial<NewNotice> = {}): NewNotice => ({
  id: uuid(),
  key: uuid(),
  kind: "reminder",
  appointmentId,
  dueAt: at("08:00"),
  ...changes,
});

export const staffSession = (changes: Partial<StaffSessionRecord> = {}): StaffSessionRecord => ({
  id: uuid(),
  hash: digest(),
  use: "panel",
  device: "Safari no iPhone",
  startedAt: at("08:00"),
  expiresAt: at("20:00"),
  idleUntil: null,
  ...changes,
});

export const auditEntry = (changes: Partial<AuditEntry> = {}): AuditEntry => ({
  id: uuid(),
  at: at("09:00"),
  actor: "professional",
  action: "intake_read",
  subject: { type: "appointment", id: uuid() },
  intakeVersion: 1,
  outcome: "ok",
  sessionId: null,
  requestId: "pedido-1",
  ...changes,
});
