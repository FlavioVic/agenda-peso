/** Vão para o paciente pelo WhatsApp: sozinhos, quando há `Messenger`, ou quando o nutricionista aperta enviar. */
export const PATIENT_NOTICE_KINDS = [
  "booked",
  "reminder",
  "rescheduled",
  "cancelled",
  "link",
  "missed",
  "agreed",
] as const;
export type PatientNoticeKind = (typeof PATIENT_NOTICE_KINDS)[number];

/** Só saem quando alguém pede: nenhum fato da agenda as faz nascer. */
export const ASKED_KINDS = ["link", "agreed"] as const satisfies PatientNoticeKind[];
export type AskedKind = (typeof ASKED_KINDS)[number];

/**
 * Vão sozinhos para o e-mail do nutricionista, sem nome e sem resposta.
 * `near_change`: o paciente mexeu em consulta de hoje ou de amanhã.
 */
export const STAFF_NOTICE_KINDS = ["near_change"] as const;
export type StaffNoticeKind = (typeof STAFF_NOTICE_KINDS)[number];

export type NoticeKind = PatientNoticeKind | StaffNoticeKind;

export const NOTICE_STATUSES = ["pending", "prepared", "sent", "dismissed", "failed"] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];

/** O que o paciente quis dizer ao responder no WhatsApp. `other` é tudo o que uma pessoa precisa ler. */
export const REPLY_INTENTS = ["coming", "change", "other"] as const;
export type ReplyIntent = (typeof REPLY_INTENTS)[number];

export type NoticeUrgency = "overdue" | "today" | "later";

/** O que aconteceu com a consulta. */
export type AgendaFact = "booked" | "rescheduled" | "cancelled" | "completed" | "no_show" | "reopened";
