/** Vão para o paciente pelo WhatsApp, e só quando o nutricionista aperta enviar. */
export const PATIENT_NOTICE_KINDS = ["booked", "intake_pending", "reminder", "rescheduled", "cancelled"] as const;
export type PatientNoticeKind = (typeof PATIENT_NOTICE_KINDS)[number];

/** Vão sozinhos para o e-mail do nutricionista, sem nome e sem resposta. */
export const STAFF_NOTICE_KINDS = ["intake_received", "intake_corrected"] as const;
export type StaffNoticeKind = (typeof STAFF_NOTICE_KINDS)[number];

export type NoticeKind = PatientNoticeKind | StaffNoticeKind;

export const NOTICE_STATUSES = ["pending", "prepared", "sent", "dismissed", "failed"] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];

export type NoticeUrgency = "overdue" | "today" | "later";
