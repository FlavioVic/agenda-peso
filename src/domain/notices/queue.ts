import type { Booked } from "../scheduling/agenda";
import { endsAt, startsAt } from "../scheduling/appointment";
import { addMinutes, compareSlots, slotAt } from "../scheduling/time";
import type { AppointmentStatus, Instant } from "../scheduling/types";
import type { NoticeStatus, NoticeUrgency, PatientNoticeKind } from "./types";

/** Aviso ao paciente que ainda não saiu. */
export interface OpenNotice {
  kind: PatientNoticeKind;
  dueAt: Instant;
  appointment: Booked;
}

const WEEK = 7 * 1440;
const MONTH = 30 * 1440;

interface Validity {
  statuses: AppointmentStatus[];
  until: "start" | "end";
  extra?: number;
  /** Antes da hora marcada, ainda não há o que contar. */
  onlyAfterStart?: boolean;
}

/** Em que situação da consulta cada mensagem é verdade, e até quantos minutos depois de quê. */
const VALID: Record<PatientNoticeKind, Validity> = {
  booked: { statuses: ["confirmed"], until: "end" },
  reminder: { statuses: ["confirmed"], until: "start" },
  rescheduled: { statuses: ["confirmed"], until: "end" },
  link: { statuses: ["confirmed"], until: "end" },
  cancelled: { statuses: ["cancelled"], until: "end" },
  // Uma semana é quanto o link ainda abre depois da consulta.
  missed: { statuses: ["no_show"], until: "end", extra: WEEK },
  // Com algo combinado, o link abre por noventa dias: quem recebe no último ainda tem dois meses para ler.
  agreed: { statuses: ["confirmed", "completed"], until: "end", extra: MONTH, onlyAfterStart: true },
};

export function makesSense(kind: PatientNoticeKind, appointment: Booked, now: Instant): boolean {
  const { statuses, until, extra = 0, onlyAfterStart = false } = VALID[kind];
  if (!statuses.includes(appointment.status) || (onlyAfterStart && now < startsAt(appointment))) return false;
  return now < addMinutes(until === "start" ? startsAt(appointment) : endsAt(appointment), extra);
}

/** Atrasado ou de hoje: é o que o menu conta e o que entra na vez. */
export const isDue = ({ urgency }: { urgency: NoticeUrgency }) => urgency !== "later";

/**
 * O que espera por uma pessoa. Com o envio automático, só o que não conseguiu sair e o que alguém abriu no WhatsApp sem
 * dizer se mandou.
 */
export const waitsForPerson = (
  notice: { urgency: NoticeUrgency; status: NoticeStatus; isStuck: boolean },
  isAutomatic: boolean,
) => isDue(notice) && (!isAutomatic || notice.isStuck || notice.status === "prepared");

/** Contado em dias: às 7h40, o que vence às 8h já é de hoje. */
export function urgencyOf(dueAt: Instant, now: Instant): NoticeUrgency {
  const due = slotAt(dueAt).day;
  const today = slotAt(now).day;
  return due < today ? "overdue" : due === today ? "today" : "later";
}

/**
 * Todas dizem o dia, a hora e o link. Enviar ou dispensar qualquer mensagem de uma consulta encerra também estas,
 * para a mesma pessoa não receber duas.
 */
export const COVERED_BY_ANY_MESSAGE = ["rescheduled", "booked", "link"] as const satisfies PatientNoticeKind[];

/** Da que diz mais para a que diz menos. */
const STRENGTH: PatientNoticeKind[] = ["cancelled", "missed", "agreed", "reminder", ...COVERED_BY_ANY_MESSAGE];
const URGENCY_ORDER: NoticeUrgency[] = ["overdue", "today", "later"];

/** A fila como a tela mostra: sem o que o tempo venceu e com uma mensagem por vez para cada consulta. */
export function arrangeQueue<Notice extends OpenNotice>(notices: Notice[], now: Instant) {
  const current = notices
    .filter(({ kind, appointment }) => makesSense(kind, appointment, now))
    .map((notice) => ({ ...notice, urgency: urgencyOf(notice.dueAt, now) }));
  type Item = (typeof current)[number];

  // O lembrete que ainda vai vencer não esconde nada: a confirmação é para hoje.
  const hides = (strong: Item, weak: Item) =>
    strong.appointment.id === weak.appointment.id &&
    STRENGTH.indexOf(strong.kind) < STRENGTH.indexOf(weak.kind) &&
    !(strong.kind === "reminder" && strong.urgency === "later");

  return current
    .filter((notice) => !current.some((other) => hides(other, notice)))
    .sort(
      (a, b) =>
        URGENCY_ORDER.indexOf(a.urgency) - URGENCY_ORDER.indexOf(b.urgency) ||
        compareSlots(a.appointment, b.appointment) ||
        a.dueAt.localeCompare(b.dueAt),
    );
}
