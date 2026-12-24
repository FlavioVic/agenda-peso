import type { AuditEntry, Dependencies } from "@/application/ports";
import type { Actor } from "@/domain/audit";

/** Quem está pedindo. Os ids são os da sessão e do pedido, nunca o segredo. */
export interface Reader {
  actor: Actor;
  sessionId: string | null;
  requestId: string;
}

type Fact = Pick<AuditEntry, "action" | "subject"> & Partial<Pick<AuditEntry, "intakeVersion" | "outcome">>;

export const trailEntry = (
  { ids, clock }: Pick<Dependencies, "ids" | "clock">,
  reader: Reader,
  { intakeVersion = null, outcome = "ok", ...fact }: Fact,
): AuditEntry => ({ id: ids.next(), at: clock.now(), ...reader, ...fact, intakeVersion, outcome });
