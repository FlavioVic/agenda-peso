import type { Actor, AuditAction } from "@/domain/audit";
import type { Instant } from "@/domain/scheduling/types";

/** Só ids: nome, telefone, endereço de rede e resposta nunca entram aqui. */
export interface AuditEntry {
  id: string;
  at: Instant;
  actor: Actor;
  action: AuditAction;
  subject: { type: "appointment" | "patient" | "account"; id: string | null };
  intakeVersion: number | null;
  outcome: "ok" | "denied";
  sessionId: string | null;
  requestId: string;
}

/** A trilha só cresce: nem a aplicação consegue mudar ou apagar uma linha. */
export interface AuditRepository {
  append(entry: AuditEntry): Promise<void>;
  /** Da mais nova para a mais velha. */
  ofAppointment(appointmentId: string): Promise<AuditEntry[]>;
  /** Da mais nova para a mais velha. */
  recent(limit: number): Promise<(AuditEntry & { device: string | null })[]>;
}
