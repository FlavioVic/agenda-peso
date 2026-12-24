import { and, desc, eq } from "drizzle-orm";
import type { AuditEntry, AuditRepository } from "@/application/ports";
import { auditLog, staffSessions } from "../schema";
import type { Scope } from "./scope";

function toEntry(row: typeof auditLog.$inferSelect): AuditEntry {
  const { id, at, actor, action, subjectType, subjectId, intakeVersion, outcome, sessionId, requestId } = row;
  return {
    id,
    at,
    actor,
    action,
    subject: { type: subjectType, id: subjectId },
    intakeVersion,
    outcome,
    sessionId,
    requestId,
  };
}

export function createAuditRepository({ tx, professionalId }: Scope): AuditRepository {
  const isMine = eq(auditLog.professionalId, professionalId);
  const newestFirst = [desc(auditLog.at), desc(auditLog.insertionOrder)];

  return {
    async append({ subject, ...entry }) {
      await tx.insert(auditLog).values({ ...entry, professionalId, subjectType: subject.type, subjectId: subject.id });
    },

    async ofAppointment(appointmentId) {
      const rows = await tx
        .select()
        .from(auditLog)
        .where(and(isMine, eq(auditLog.subjectType, "appointment"), eq(auditLog.subjectId, appointmentId)))
        .orderBy(...newestFirst);
      return rows.map(toEntry);
    },

    async recent(limit) {
      const rows = await tx
        .select({ entry: auditLog, device: staffSessions.device })
        .from(auditLog)
        .leftJoin(staffSessions, eq(staffSessions.id, auditLog.sessionId))
        .where(isMine)
        .orderBy(...newestFirst)
        .limit(limit);
      return rows.map(({ entry, device }) => ({ ...toEntry(entry), device }));
    },
  };
}
