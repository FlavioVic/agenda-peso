import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, pgEnum, pgTable, smallint, text, timestamp, uuid } from "drizzle-orm/pg-core";

const instant = (name: string) => timestamp(name, { withTimezone: true });

export const appointmentMode = pgEnum("appointment_mode", ["presencial", "online"]);
export const appointmentStatus = pgEnum("appointment_status", ["confirmed", "cancelled"]);

/** Regras da agenda. A tabela tem sempre uma única linha. */
export const settings = pgTable(
  "settings",
  {
    id: boolean().primaryKey().default(true),
    bufferMinutes: integer("buffer_minutes").notNull().default(0),
    minNoticeMinutes: integer("min_notice_minutes").notNull().default(120),
    changeNoticeMinutes: integer("change_notice_minutes").notNull().default(1440),
    horizonDays: integer("horizon_days").notNull().default(60),
  },
  (table) => [check("settings_single_row", sql`${table.id}`)],
);

export const services = pgTable(
  "services",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    description: text().notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    allowsOnline: boolean("allows_online").notNull().default(true),
    position: smallint().notNull(),
  },
  (table) => [check("services_duration_positive", sql`${table.durationMinutes} > 0`)],
);

export const workingHours = pgTable(
  "working_hours",
  {
    id: uuid().primaryKey().defaultRandom(),
    weekday: smallint().notNull(),
    startMinute: integer("start_minute").notNull(),
    endMinute: integer("end_minute").notNull(),
  },
  (table) => [
    check("working_hours_weekday", sql`${table.weekday} between 0 and 6`),
    check(
      "working_hours_order",
      sql`${table.startMinute} >= 0 and ${table.startMinute} < ${table.endMinute} and ${table.endMinute} <= 1440`,
    ),
  ],
);

export const blocks = pgTable(
  "blocks",
  {
    id: uuid().primaryKey().defaultRandom(),
    fromDay: date("from_day").notNull(),
    toDay: date("to_day").notNull(),
    startMinute: integer("start_minute").notNull(),
    endMinute: integer("end_minute").notNull(),
    reason: text().notNull().default(""),
  },
  (table) => [
    check("blocks_days_order", sql`${table.fromDay} <= ${table.toDay}`),
    check(
      "blocks_minutes_order",
      sql`${table.startMinute} >= 0 and ${table.startMinute} < ${table.endMinute} and ${table.endMinute} <= 1440`,
    ),
  ],
);

/**
 * A migração 0001 acrescenta `appointments_no_overlap`, uma restrição de exclusão que o
 * Drizzle ainda não sabe declarar: duas consultas confirmadas nunca se sobrepõem.
 */
export const appointments = pgTable(
  "appointments",
  {
    id: uuid().primaryKey().defaultRandom(),
    code: text().notNull().unique(),
    serviceId: text("service_id")
      .notNull()
      .references(() => services.id),
    mode: appointmentMode().notNull(),
    startsAt: instant("starts_at").notNull(),
    endsAt: instant("ends_at").notNull(),
    status: appointmentStatus().notNull().default("confirmed"),
    patientName: text("patient_name").notNull(),
    patientPhone: text("patient_phone").notNull(),
    patientEmail: text("patient_email"),
    /** Quando o nutricionista abriu a consulta pela primeira vez. Nulo aparece como "Nova". */
    seenAt: instant("seen_at"),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (table) => [check("appointments_order", sql`${table.startsAt} < ${table.endsAt}`), index("appointments_starts_at").on(table.startsAt)],
);

/** Anos cujos feriados nacionais já viraram bloqueios. */
export const holidayYears = pgTable("holiday_years", { year: smallint().primaryKey() });

/** Respostas de saúde: só o texto cifrado chega ao banco. */
export const intakes = pgTable("intakes", {
  appointmentId: uuid("appointment_id")
    .primaryKey()
    .references(() => appointments.id, { onDelete: "cascade" }),
  encryptedAnswers: text("encrypted_answers").notNull(),
  consentVersion: text("consent_version").notNull(),
  submittedAt: instant("submitted_at").notNull().defaultNow(),
});

export const rateLimits = pgTable("rate_limits", {
  key: text().primaryKey(),
  hits: integer().notNull(),
  resetsAt: instant("resets_at").notNull(),
});
