/** Quem fez. `system` é a tarefa agendada. */
export type Actor = "patient" | "professional" | "system";

/** O que fica na trilha. Nenhuma ação leva nome, telefone ou resposta. */
export const AUDIT_ACTIONS = [
  "intake_read",
  "intake_pdf",
  "patient_read",
  "patient_updated",
  "link_renewed",
  "answers_unlocked",
  "signed_in",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
