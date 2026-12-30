import { desc, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  date,
  foreignKey,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { APPOINTMENT_STATUSES } from "../../../domain/scheduling/types";
import { insertionOrder, instant, isPeriod, periodColumns, professionalId } from "./columns";
import { mode, professionals, visitKind } from "./practice";

export const appointmentStatus = pgEnum("appointment_status", APPOINTMENT_STATUSES);
export const actor = pgEnum("actor", ["patient", "professional", "system"]);
export const changeType = pgEnum("change_type", [
  "booked",
  "rescheduled",
  "cancelled",
  "completed",
  "no_show",
  "reopened",
]);

export const patients = pgTable(
  "patients",
  {
    id: uuid().primaryKey(),
    professionalId: professionalId().references(() => professionals.id),
    /** WhatsApp e nome sem acento e sem caixa. É o que impede cadastro repetido e o que a busca lê. */
    key: text().notNull(),
    name: text().notNull(),
    phone: text(),
    createdAt: instant("created_at").notNull(),
    /** Depois disso a linha só segura o histórico da agenda, sem dizer de quem era. */
    erasedAt: instant("erased_at"),
    /** A ficha em que esta foi juntada. A linha fica: quem marcar de novo com estes dados cai na ficha certa. */
    mergedInto: uuid("merged_into"),
    /** A última vez em que foi chamada para marcar o retorno. */
    calledAt: instant("called_at"),
  },
  (table) => [
    unique("patients_key").on(table.professionalId, table.key),
    unique("patients_owner").on(table.professionalId, table.id),
    index("patients_by_phone").on(table.professionalId, table.phone),
    foreignKey({
      name: "patients_merged_into",
      columns: [table.professionalId, table.mergedInto],
      foreignColumns: [table.professionalId, table.id],
    }),
    check("patients_merged_into_other", sql`${table.mergedInto} <> ${table.id}`),
    index("patients_merged")
      .on(table.mergedInto)
      .where(sql`${table.mergedInto} is not null`),
    check("patients_name", sql`${table.name} <> ''`),
    check("patients_phone", sql`${table.phone} ~ '^[0-9]{10,11}$'`),
    check("patients_phone_until_erased", sql`(${table.phone} is null) = (${table.erasedAt} is not null)`),
  ],
);

/**
 * O horário é o do relógio da parede: dia e minutos. Se o governo mudar o horário de verão, a consulta das
 * 10h continua às 10h. A migração `prevent_overlaps` garante que duas não canceladas nunca se cruzam.
 */
export const appointments = pgTable(
  "appointments",
  {
    id: uuid().primaryKey(),
    professionalId: professionalId().references(() => professionals.id),
    patientId: uuid("patient_id").notNull(),
    /** De que ficha veio, quando duas foram juntadas. É por aqui que se separa de novo. */
    movedFrom: uuid("moved_from"),
    kind: visitKind().notNull(),
    mode: mode().notNull(),
    day: date().notNull(),
    ...periodColumns(),
    status: appointmentStatus().notNull().default("confirmed"),
    cancelledBy: actor("cancelled_by"),
    sequence: integer().notNull().default(0),
    /** A `sequence` em que o paciente disse que vem. Diferente da atual, a resposta era sobre outra hora. */
    comingSequence: integer("coming_sequence"),
    idempotencyKey: uuid("idempotency_key").notNull(),
    createdAt: instant("created_at").notNull(),
  },
  (table) => [
    // A chave composta impede consulta de um profissional apontar para paciente de outro.
    foreignKey({
      name: "appointments_patient",
      columns: [table.professionalId, table.patientId],
      foreignColumns: [patients.professionalId, patients.id],
    }),
    unique("appointments_owner").on(table.professionalId, table.id),
    unique("appointments_idempotency_key").on(table.professionalId, table.idempotencyKey),
    isPeriod("appointments_period", table),
    check("appointments_cancelled_by", sql`(${table.status} = 'cancelled') = (${table.cancelledBy} is not null)`),
    index("appointments_by_day").on(table.professionalId, table.day, table.startMinute),
    index("appointments_by_patient").on(table.patientId, table.day),
    index("appointments_confirmed_by_end")
      .on(table.professionalId, table.day, table.endMinute)
      .where(sql`${table.status} = 'confirmed'`),
  ],
);

/** Toda chave estrangeira para consulta leva o profissional junto. */
export const ofAppointment = (name: string, table: { professionalId: AnyPgColumn; appointmentId: AnyPgColumn }) =>
  foreignKey({
    name,
    columns: [table.professionalId, table.appointmentId],
    foreignColumns: [appointments.professionalId, appointments.id],
  });

/** Só cresce. `day` e `startMinute` dizem onde a consulta ficou depois da mudança. */
export const appointmentChanges = pgTable(
  "appointment_changes",
  {
    id: uuid().primaryKey().defaultRandom(),
    insertionOrder: insertionOrder(),
    professionalId: professionalId(),
    appointmentId: uuid("appointment_id").notNull(),
    type: changeType().notNull(),
    by: actor().notNull(),
    at: instant().notNull(),
    day: date().notNull(),
    startMinute: integer("start_minute").notNull(),
  },
  (table) => [
    ofAppointment("appointment_changes_appointment", table),
    index("appointment_changes_by_time").on(table.professionalId, desc(table.at)),
  ],
);
