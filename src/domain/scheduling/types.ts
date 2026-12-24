/** Dia civil no fuso do consultório: "2027-03-15". Compara com < e >. */
export type Day = string;

/** Minutos desde a meia-noite, no fuso do consultório. */
export type Minutes = number;

/** Momento exato, sempre no formato de `Date.toISOString()`. Compara com < e >. */
export type Instant = string;

export const VISIT_KINDS = ["first", "return"] as const;
export type VisitKind = (typeof VISIT_KINDS)[number];

export const MODES = ["in_person", "online"] as const;
export type Mode = (typeof MODES)[number];

export const APPOINTMENT_STATUSES = ["confirmed", "cancelled", "completed", "no_show"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

/** O fim não faz parte do período: 10h às 11h e 11h às 12h não se cruzam. */
export interface Period {
  start: Minutes;
  end: Minutes;
}

export interface Slot {
  day: Day;
  start: Minutes;
}

export interface DayStarts {
  day: Day;
  starts: Minutes[];
}

/** Vale em cada dia de `fromDay` a `toDay`, sempre na mesma faixa de horário. */
export interface Block extends Period {
  id: string;
  fromDay: Day;
  toDay: Day;
  reason: string;
  source: "manual" | "holiday";
}

export interface KindRules {
  durationMinutes: Minutes;
  modes: Mode[];
}

export interface AgendaRules {
  /** Sete posições, começando no domingo. Lista vazia é dia sem atendimento. */
  weekHours: Period[][];
  kinds: Record<VisitKind, KindRules>;
  /** Folga obrigatória entre duas consultas. */
  bufferMinutes: Minutes;
  /** Antecedência mínima para o paciente marcar. */
  noticeMinutes: Minutes;
  /** Até quanto antes o paciente remarca ou cancela sozinho. */
  changeNoticeMinutes: Minutes;
  /** Quantos dias para a frente a agenda fica aberta ao paciente. */
  horizonDays: number;
  /** Desligado, os bloqueios de feriado continuam guardados, mas não fecham a agenda. */
  closesOnHolidays: boolean;
}

/** Quem atende, onde e como falar. Os quatro primeiros campos entram no texto do aceite. */
export interface Practice {
  professionalName: string;
  professionalCrn: string;
  privacyContact: string;
  city: string;
  address: string | null;
  meetingUrl: string | null;
  /** DDD e número, só dígitos. */
  phone: string | null;
}
