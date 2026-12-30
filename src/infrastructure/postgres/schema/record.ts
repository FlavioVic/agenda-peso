import { sql } from "drizzle-orm";
import { check, date, foreignKey, index, integer, pgTable, primaryKey, text, unique, uuid } from "drizzle-orm/pg-core";
import { SCREEN_IDS } from "../../../domain/intake/types";
import { ofAppointment, patients } from "./agenda";
import { digest, insertionOrder, instant, isDigest, professionalId, sealedColumns } from "./columns";
import { mode } from "./practice";

/** Prova do aceite: o que a pessoa leu, em que versão e quando. */
export const consents = pgTable(
  "consents",
  {
    professionalId: professionalId(),
    appointmentId: uuid("appointment_id").notNull(),
    version: text().notNull(),
    textHash: digest("text_hash").notNull(),
    mode: mode().notNull(),
    acceptedAt: instant("accepted_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.appointmentId, table.version] }),
    isDigest("consents_text_hash_size", table.textHash),
    ofAppointment("consents_appointment", table),
  ],
);

/** Uma por consulta, com o número da versão que vale. É ela que põe as versões em fila. */
export const intakes = pgTable(
  "intakes",
  {
    appointmentId: uuid("appointment_id").primaryKey(),
    professionalId: professionalId(),
    latestVersion: integer("latest_version").notNull(),
  },
  (table) => [ofAppointment("intakes_appointment", table), check("intakes_version", sql`${table.latestVersion} >= 1`)],
);

/** Só recebe linha nova. A migração `protect_history` recusa mudança até do dono, menos a troca de chave. */
export const intakeVersions = pgTable(
  "intake_versions",
  {
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => intakes.appointmentId),
    version: integer().notNull(),
    professionalId: professionalId(),
    consentVersion: text("consent_version").notNull(),
    submittedAt: instant("submitted_at").notNull(),
    ...sealedColumns(),
  },
  (table) => [
    primaryKey({ columns: [table.appointmentId, table.version] }),
    ofAppointment("intake_versions_appointment", table),
    index("intake_versions_corrected")
      .on(table.professionalId, table.submittedAt)
      .where(sql`${table.version} > 1`),
  ],
);

/** O que a IA escreveu sobre uma versão. Some junto com ela, sem depender de quem apaga se lembrar. */
export const intakeSummaries = pgTable(
  "intake_summaries",
  {
    appointmentId: uuid("appointment_id").notNull(),
    version: integer().notNull(),
    professionalId: professionalId(),
    createdAt: instant("created_at").notNull(),
    ...sealedColumns(),
  },
  (table) => [
    primaryKey({ columns: [table.appointmentId, table.version] }),
    ofAppointment("intake_summaries_appointment", table),
    foreignKey({
      name: "intake_summaries_version",
      columns: [table.appointmentId, table.version],
      foreignColumns: [intakeVersions.appointmentId, intakeVersions.version],
    }).onDelete("cascade"),
  ],
);

/** O que a pessoa ainda não enviou. O nutricionista não vê. */
export const intakeDrafts = pgTable(
  "intake_drafts",
  {
    appointmentId: uuid("appointment_id").primaryKey(),
    professionalId: professionalId(),
    screenId: text("screen_id", { enum: SCREEN_IDS }).notNull(),
    revision: integer().notNull(),
    savedAt: instant("saved_at").notNull(),
    ...sealedColumns(),
  },
  (table) => [ofAppointment("intake_drafts_appointment", table)],
);

/** Valor e método cifrados juntos: "gordura, dobras" já diz demais sozinho. */
export const measurements = pgTable(
  "measurements",
  {
    id: uuid().primaryKey(),
    insertionOrder: insertionOrder(),
    professionalId: professionalId(),
    patientId: uuid("patient_id").notNull(),
    /** De que ficha veio, quando duas foram juntadas. */
    movedFrom: uuid("moved_from"),
    measureId: text("measure_id").notNull(),
    day: date().notNull(),
    /** Uma por vez que alguém preencheu o formulário. Várias medidas dividem a mesma. */
    idempotencyKey: uuid("idempotency_key").notNull().defaultRandom(),
    ...sealedColumns(),
  },
  (table) => [
    unique("measurements_idempotency_key").on(
      table.professionalId,
      table.idempotencyKey,
      table.patientId,
      table.day,
      table.measureId,
    ),
    foreignKey({
      name: "measurements_patient",
      columns: [table.professionalId, table.patientId],
      foreignColumns: [patients.professionalId, patients.id],
    }),
    index("measurements_by_patient").on(table.patientId, table.day),
  ],
);

/** Um texto do nutricionista por consulta. */
const writtenColumns = () => ({
  appointmentId: uuid("appointment_id").primaryKey(),
  professionalId: professionalId(),
  revision: integer().notNull(),
  savedAt: instant("saved_at").notNull(),
  ...sealedColumns(),
});

/** Só ele lê. */
export const notes = pgTable("notes", writtenColumns(), (table) => [ofAppointment("notes_appointment", table)]);

/** O que ficou combinado. O paciente lê pelo link, com os 4 números: por isso não mora junto da anotação. */
export const agreements = pgTable("agreements", writtenColumns(), (table) => [
  ofAppointment("agreements_appointment", table),
]);
