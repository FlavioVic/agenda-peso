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
  "summary_read",
  /** As respostas foram à IA, sem nome nem telefone, e voltou um resumo. */
  "summary_written",
  "measurement_removed",
  "password_changed",
  "recovery_codes_created",
  "second_factor_on",
  "second_factor_off",
  "connector_added",
  "patient_exported",
  "patient_erased",
  "patient_joined",
  "patient_separated",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];
