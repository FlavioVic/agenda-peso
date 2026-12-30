import { and, asc, eq, inArray, or } from "drizzle-orm";
import type { PatientFootprint } from "@/application/ports";
import { accessTokens, appointmentChanges, appointments, auditLog, consents, outbox } from "../schema";
import type { Scope } from "./scope";

/** O que ficou em volta das consultas de uma pessoa. `people` são os ids dela: o da ficha e os das juntadas. */
export async function readFootprint({ tx, professionalId }: Scope, people: string[]): Promise<PatientFootprint> {
  const visits = tx
    .select({ id: appointments.id })
    .from(appointments)
    .where(and(eq(appointments.professionalId, professionalId), inArray(appointments.patientId, people)));
  const { type, by, at } = appointmentChanges;
  const { version, textHash, mode, acceptedAt } = consents;
  const { use, createdBy, createdAt, expiresAt, revokedAt } = accessTokens;
  const { kind, dueAt, status, statusAt } = outbox;
  const { action, actor, intakeVersion, outcome } = auditLog;
  const subject = [
    and(eq(auditLog.subjectType, "appointment"), inArray(auditLog.subjectId, visits)),
    and(eq(auditLog.subjectType, "patient"), inArray(auditLog.subjectId, people)),
  ];

  const accesses = await tx
    .select({ at: auditLog.at, action, actor, subjectId: auditLog.subjectId, intakeVersion, outcome })
    .from(auditLog)
    .where(and(eq(auditLog.professionalId, professionalId), or(...subject)))
    .orderBy(asc(auditLog.insertionOrder));
  return {
    changes: await tx
      .select({ appointmentId: appointmentChanges.appointmentId, type, by, at })
      .from(appointmentChanges)
      .where(inArray(appointmentChanges.appointmentId, visits))
      .orderBy(asc(appointmentChanges.insertionOrder)),
    consents: await tx
      .select({ appointmentId: consents.appointmentId, version, textHash, mode, acceptedAt })
      .from(consents)
      .where(inArray(consents.appointmentId, visits))
      .orderBy(asc(acceptedAt)),
    links: await tx
      .select({ appointmentId: accessTokens.appointmentId, use, createdBy, createdAt, expiresAt, revokedAt })
      .from(accessTokens)
      .where(inArray(accessTokens.appointmentId, visits))
      .orderBy(asc(accessTokens.insertionOrder)),
    notices: await tx
      .select({ appointmentId: outbox.appointmentId, kind, dueAt, status, statusAt })
      .from(outbox)
      .where(inArray(outbox.appointmentId, visits))
      .orderBy(asc(outbox.insertionOrder)),
    accesses: accesses.map(({ subjectId, ...access }) => ({ ...access, subjectId: subjectId! })),
  };
}
