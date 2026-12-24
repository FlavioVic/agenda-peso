import { desc, sql } from "drizzle-orm";
import { check, index, integer, pgEnum, pgTable, text, unique, uuid } from "drizzle-orm/pg-core";
import { AUDIT_ACTIONS } from "../../../domain/audit";
import { NOTICE_STATUSES, PATIENT_NOTICE_KINDS, STAFF_NOTICE_KINDS } from "../../../domain/notices/types";
import { actor, ofAppointment } from "./agenda";
import { insertionOrder, instant, professionalId } from "./columns";
import { professionals } from "./practice";

export const noticeKind = pgEnum("notice_kind", [...PATIENT_NOTICE_KINDS, ...STAFF_NOTICE_KINDS]);
export const noticeStatus = pgEnum("notice_status", NOTICE_STATUSES);
export const auditAction = pgEnum("audit_action", AUDIT_ACTIONS);
export const auditSubject = pgEnum("audit_subject", ["appointment", "patient", "account"]);
export const auditOutcome = pgEnum("audit_outcome", ["ok", "denied"]);

/** Fila de saída. Guarda só o tipo e a consulta: o texto da mensagem nasce na hora e não é gravado. */
export const outbox = pgTable(
  "outbox",
  {
    id: uuid().primaryKey(),
    insertionOrder: insertionOrder(),
    professionalId: professionalId(),
    /** O fato que gerou o aviso. Fato repetido não gera outro. */
    key: text().notNull(),
    kind: noticeKind().notNull(),
    appointmentId: uuid("appointment_id").notNull(),
    dueAt: instant("due_at").notNull(),
    status: noticeStatus().notNull().default("pending"),
    /** Quando chegou à situação atual. Nulo enquanto ninguém mexeu. */
    statusAt: instant("status_at"),
    attempts: integer().notNull().default(0),
    /** Até quando um despachante segura este aviso. */
    leasedUntil: instant("leased_until"),
  },
  (table) => [
    unique("outbox_key").on(table.professionalId, table.key),
    ofAppointment("outbox_appointment", table),
    check("outbox_attempts", sql`${table.attempts} >= 0`),
    index("outbox_open")
      .on(table.professionalId, table.dueAt)
      .where(sql`${table.status} in ('pending', 'prepared')`),
    index("outbox_by_appointment").on(table.appointmentId),
  ],
);

/** Quem leu o quê. Só ids, e nunca se altera: nem pela aplicação, nem pelo dono. */
export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid().primaryKey(),
    insertionOrder: insertionOrder(),
    at: instant().notNull(),
    professionalId: professionalId().references(() => professionals.id),
    actor: actor().notNull(),
    action: auditAction().notNull(),
    subjectType: auditSubject("subject_type").notNull(),
    subjectId: uuid("subject_id"),
    intakeVersion: integer("intake_version"),
    outcome: auditOutcome().notNull(),
    /** Sem chave estrangeira: a sessão some em 90 dias, e a linha fica 20 anos. */
    sessionId: uuid("session_id"),
    requestId: text("request_id").notNull(),
  },
  (table) => [
    index("audit_log_by_time").on(table.professionalId, desc(table.at), desc(table.insertionOrder)),
    index("audit_log_by_subject").on(table.professionalId, table.subjectId, desc(table.at)),
  ],
);
