import { and, eq, inArray, type SQL, sql } from "drizzle-orm";
import type { AppointmentRecord } from "@/application/ports";
import type { IntakeStatus } from "@/domain/intake/types";
import { appointments, intakeDrafts, intakes, patients } from "../schema";
import type { Scope } from "./scope";

const fields = {
  id: appointments.id,
  patientId: patients.id,
  patientName: patients.name,
  patientPhone: patients.phone,
  kind: appointments.kind,
  mode: appointments.mode,
  day: appointments.day,
  start: appointments.startMinute,
  end: appointments.endMinute,
  status: appointments.status,
  cancelledBy: appointments.cancelledBy,
  sequence: appointments.sequence,
  intake: sql<IntakeStatus>`case
    when ${intakes.appointmentId} is not null then 'sent'
    when ${intakeDrafts.appointmentId} is not null then 'draft'
    else 'not_started' end`,
  saidComing: sql<boolean>`${appointments.comingSequence} is not distinct from ${appointments.sequence}`,
  createdAt: appointments.createdAt,
};

/** Consultas com o paciente e a situação da anamnese. Quem chama acrescenta a ordem e o limite. */
export const selectAppointments = ({ tx, professionalId }: Scope, ...conditions: SQL[]) =>
  tx
    .select(fields)
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .leftJoin(intakes, eq(intakes.appointmentId, appointments.id))
    .leftJoin(intakeDrafts, eq(intakeDrafts.appointmentId, appointments.id))
    .where(and(eq(appointments.professionalId, professionalId), ...conditions));

type Row = Awaited<ReturnType<typeof selectAppointments>>[number];

export function toAppointment({ patientId, patientName, patientPhone, ...row }: Row): AppointmentRecord {
  // Cadastro apagado não tem telefone. A consulta antiga dele continua na agenda.
  return { ...row, patient: { id: patientId, name: patientName, phone: patientPhone ?? "" } };
}

/** Troca `appointmentId` pela consulta inteira, em uma ida ao banco e na mesma ordem. */
export async function withAppointments<R extends { appointmentId: string }>(
  scope: Scope,
  rows: R[],
): Promise<(Omit<R, "appointmentId"> & { appointment: AppointmentRecord })[]> {
  if (rows.length === 0) return [];
  const ids = [...new Set(rows.map((row) => row.appointmentId))];
  const found = await selectAppointments(scope, inArray(appointments.id, ids));
  const byId = new Map(found.map((row) => [row.id, toAppointment(row)]));
  return rows.map(({ appointmentId, ...row }) => ({ ...row, appointment: byId.get(appointmentId)! }));
}
