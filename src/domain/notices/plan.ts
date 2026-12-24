import type { Actor } from "../audit";
import type { Calendar } from "../scheduling/agenda";
import { addDays, slotAt } from "../scheduling/time";
import type { Day, Instant, Slot } from "../scheduling/types";
import { toDaytime } from "./daytime";
import { isWorthReminding, reminderDue } from "./reminder";
import type { AgendaFact, NoticeKind, PatientNoticeKind } from "./types";

/** `blocks` precisa cobrir de hoje até o dia da consulta. */
export interface AgendaEvent extends Calendar {
  fact: AgendaFact;
  by: Actor;
  slot: Slot;
  /** A hora antiga, ao remarcar. */
  before?: Slot | undefined;
  now: Instant;
}

export interface PlannedNotice {
  kind: NoticeKind;
  dueAt: Instant;
}

/** O que contar ao paciente assim que acontece. */
const ANNOUNCEMENT: Partial<Record<AgendaFact, PatientNoticeKind>> = {
  booked: "booked",
  rescheduled: "rescheduled",
  cancelled: "cancelled",
  no_show: "missed",
};

export function planNotices(event: AgendaEvent): PlannedNotice[] {
  const { fact, slot, now } = event;
  const notices: PlannedNotice[] = [];
  const announcement = ANNOUNCEMENT[fact];
  if (announcement) notices.push({ kind: announcement, dueAt: toDaytime(now) });
  if (fact === "booked" || fact === "rescheduled") {
    const due = reminderDue(event, slot);
    if (due && isWorthReminding(due, now)) notices.push({ kind: "reminder", dueAt: due });
  }
  // Sem esperar as 8h: às 22h ainda dá para refazer a manhã seguinte, e e-mail não acorda ninguém.
  if (isNearChange(event)) notices.push({ kind: "near_change", dueAt: now });
  return notices;
}

function isNearChange({ fact, by, slot, before, now }: AgendaEvent): boolean {
  if (by !== "patient" || !(fact === "booked" || fact === "rescheduled" || fact === "cancelled")) return false;
  const today = slotAt(now).day;
  const isNear = (day: Day) => today <= day && day <= addDays(today, 1);
  return isNear(slot.day) || (before !== undefined && isNear(before.day));
}
