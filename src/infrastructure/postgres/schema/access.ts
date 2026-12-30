import { sql } from "drizzle-orm";
import { type AnyPgColumn, check, index, integer, pgEnum, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { ofAppointment } from "./agenda";
import { digest, insertionOrder, instant, isDigest, professionalId } from "./columns";
import { professionals } from "./practice";

export const tokenUse = pgEnum("token_use", ["link", "unlock"]);
export const tokenSource = pgEnum("token_source", ["booking", "professional", "notice"]);

/** O token em claro nunca chega aqui: só o hash, e o banco confere o tamanho dele. */
export const accessTokens = pgTable(
  "access_tokens",
  {
    hash: digest().primaryKey(),
    insertionOrder: insertionOrder(),
    professionalId: professionalId(),
    appointmentId: uuid("appointment_id").notNull(),
    use: tokenUse().notNull(),
    /** O aparelho liberado some junto com o link que o liberou. */
    linkHash: digest("link_hash").references((): AnyPgColumn => accessTokens.hash, { onDelete: "cascade" }),
    createdBy: tokenSource("created_by").notNull(),
    createdAt: instant("created_at").notNull(),
    expiresAt: instant("expires_at").notNull(),
    revokedAt: instant("revoked_at"),
  },
  (table) => [
    isDigest("access_tokens_hash_size", table.hash),
    check("access_tokens_unlock_has_link", sql`(${table.use} = 'unlock') = (${table.linkHash} is not null)`),
    ofAppointment("access_tokens_appointment", table),
    index("access_tokens_by_appointment").on(table.appointmentId),
    index("access_tokens_by_link").on(table.linkHash),
  ],
);

export const sessionUse = pgEnum("session_use", ["panel", "code", "connector"]);

export const staffSessions = pgTable(
  "staff_sessions",
  {
    id: uuid().primaryKey(),
    professionalId: professionalId().references(() => professionals.id),
    hash: digest().notNull().unique("staff_sessions_hash"),
    use: sessionUse().notNull().default("panel"),
    /** Já resumido: "Safari no iPhone". */
    device: text().notNull(),
    startedAt: instant("started_at").notNull(),
    expiresAt: instant("expires_at").notNull(),
    /** Encerra sozinha se ninguém mexer até aqui. Nulo no aparelho que é só dele. */
    idleUntil: instant("idle_until"),
    endedAt: instant("ended_at"),
  },
  (table) => [
    isDigest("staff_sessions_hash_size", table.hash),
    index("staff_sessions_by_expiry").on(table.professionalId, table.expiresAt),
  ],
);

export const recoveryCodes = pgTable(
  "recovery_codes",
  {
    professionalId: professionalId().references(() => professionals.id),
    hash: digest().notNull(),
    usedAt: instant("used_at"),
  },
  (table) => [
    primaryKey({ columns: [table.professionalId, table.hash] }),
    isDigest("recovery_codes_hash_size", table.hash),
  ],
);

/** A chave é um HMAC: endereço de rede e telefone nunca entram aqui em claro. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: digest().primaryKey(),
    hits: integer().notNull(),
    resetsAt: instant("resets_at").notNull(),
  },
  (table) => [isDigest("rate_limits_key_size", table.key), check("rate_limits_hits", sql`${table.hits} >= 0`)],
);
