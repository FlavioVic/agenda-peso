import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { MODES, VISIT_KINDS } from "../../../domain/scheduling/types";
import { instant, isPeriod, periodColumns, professionalId, sealed } from "./columns";

export const visitKind = pgEnum("visit_kind", VISIT_KINDS);
export const mode = pgEnum("mode", MODES);
export const blockSource = pgEnum("block_source", ["manual", "holiday"]);

/** A conta. Hoje existe uma só, mas todo registro já diz de quem é. */
export const professionals = pgTable(
  "professionals",
  {
    id: uuid().primaryKey().defaultRandom(),
    /** Nula até alguém rodar `reset-password`. Sem senha, ninguém entra. */
    passwordHash: text("password_hash"),
    totpSecret: sealed("totp_secret"),
    totpKeyId: text("totp_key_id"),
    pendingTotpSecret: sealed("pending_totp_secret"),
    pendingTotpKeyId: text("pending_totp_key_id"),
    lastTotpStep: integer("last_totp_step"),
    devicesValidFrom: instant("devices_valid_from")
      .notNull()
      .default(sql`now()`),
  },
  (table) => [
    check("professionals_totp_has_key", sql`(${table.totpSecret} is null) = (${table.totpKeyId} is null)`),
    check(
      "professionals_pending_totp_has_key",
      sql`(${table.pendingTotpSecret} is null) = (${table.pendingTotpKeyId} is null)`,
    ),
  ],
);

const ownerId = () => professionalId().references(() => professionals.id);

export const settings = pgTable(
  "settings",
  {
    professionalId: ownerId().primaryKey(),
    bufferMinutes: integer("buffer_minutes").notNull(),
    noticeMinutes: integer("notice_minutes").notNull(),
    changeNoticeMinutes: integer("change_notice_minutes").notNull(),
    horizonDays: integer("horizon_days").notNull(),
    closesOnHolidays: boolean("closes_on_holidays").notNull(),
    professionalName: text("professional_name").notNull(),
    professionalCrn: text("professional_crn").notNull(),
    privacyContact: text("privacy_contact").notNull(),
    city: text().notNull(),
    address: text(),
    meetingUrl: text("meeting_url"),
    phone: text(),
    /** Sobe a cada gravação, para uma aba antiga não desfazer o que a outra mudou. */
    revision: integer().notNull().default(1),
  },
  (table) => [
    check(
      "settings_limits",
      sql`${table.bufferMinutes} >= 0 and ${table.noticeMinutes} >= 0 and ${table.changeNoticeMinutes} >= 0 and ${table.horizonDays} > 0`,
    ),
  ],
);

export const services = pgTable(
  "services",
  {
    professionalId: ownerId(),
    kind: visitKind().notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    modes: mode().array().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.professionalId, table.kind] }),
    check("services_duration", sql`${table.durationMinutes} between 1 and 1440`),
  ],
);

/** A migração `prevent_overlaps` impede duas faixas cruzadas no mesmo dia da semana. */
export const workingHours = pgTable(
  "working_hours",
  {
    professionalId: ownerId(),
    /** 0 é domingo. */
    weekday: smallint().notNull(),
    ...periodColumns(),
  },
  (table) => [
    primaryKey({ columns: [table.professionalId, table.weekday, table.startMinute] }),
    check("working_hours_weekday", sql`${table.weekday} between 0 and 6`),
    isPeriod("working_hours_period", table),
  ],
);

export const blocks = pgTable(
  "blocks",
  {
    id: uuid().primaryKey(),
    professionalId: ownerId(),
    fromDay: date("from_day").notNull(),
    toDay: date("to_day").notNull(),
    ...periodColumns(),
    reason: text().notNull(),
    source: blockSource().notNull(),
    /** Nula nos feriados, que ninguém cria tocando num botão. */
    idempotencyKey: uuid("idempotency_key"),
  },
  (table) => [
    unique("blocks_idempotency_key").on(table.professionalId, table.idempotencyKey),
    check("blocks_days", sql`${table.fromDay} <= ${table.toDay}`),
    isPeriod("blocks_period", table),
    index("blocks_by_day").on(table.professionalId, table.toDay),
  ],
);

/** Anos cujos feriados já viraram bloqueio. Sem isto, o feriado que ele liberou voltaria. */
export const holidayYears = pgTable(
  "holiday_years",
  { professionalId: ownerId(), year: smallint().notNull() },
  (table) => [primaryKey({ columns: [table.professionalId, table.year] })],
);
