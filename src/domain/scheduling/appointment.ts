import type { Actor } from "../audit";
import { fail, ok, type Result } from "../result";
import { addMinutes, instantOf } from "./time";
import type { AgendaRules, AppointmentStatus, Instant, Period, Slot } from "./types";

/** O registro inteiro da consulta serve no lugar deste. */
export interface Visit extends Slot, Period {
  status: AppointmentStatus;
  cancelledBy: Actor | null;
}

export const startsAt = ({ day, start }: Slot): Instant => instantOf({ day, start });
export const endsAt = ({ day, end }: Slot & Period): Instant => instantOf({ day, start: end });

/** Até quando o paciente remarca ou cancela sozinho, com esse minuto incluído. */
export const changeDeadline = ({ changeNoticeMinutes }: AgendaRules, visit: Slot): Instant =>
  addMinutes(startsAt(visit), -changeNoticeMinutes);

export const isCancelledByPractice = ({ status, cancelledBy }: Visit) =>
  status === "cancelled" && cancelledBy !== "patient";

export const canPatientCancel = (rules: AgendaRules, visit: Visit, now: Instant) =>
  visit.status === "confirmed" && now <= changeDeadline(rules, visit) && now < startsAt(visit);

/** Se quem cancelou foi o consultório, não há prazo: a mesma consulta volta em outra hora. */
export const canPatientReschedule = (rules: AgendaRules, visit: Visit, now: Instant) =>
  isCancelledByPractice(visit) || canPatientCancel(rules, visit, now);

/** Falta e cancelada também: a pessoa não responde tudo de novo por causa de um pneu furado. */
export const canStaffReschedule = ({ status }: Pick<Visit, "status">) => status !== "completed";

/**
 * O que o painel pode marcar. De `confirmed` sai para as outras três, e falta ou atendida só voltam para
 * `confirmed`, que é desfazer um engano. Cancelada volta remarcando, porque a hora pode ter outro dono.
 */
export function checkStatusChange(
  visit: Visit,
  to: AppointmentStatus,
  now: Instant,
): Result<null, "too_early" | "too_late"> {
  if (visit.status === to) return ok(null);
  if (visit.status !== "confirmed") {
    return to === "confirmed" && visit.status !== "cancelled" ? ok(null) : fail("too_late");
  }
  if (to === "cancelled") return now < endsAt(visit) ? ok(null) : fail("too_late");
  return now >= startsAt(visit) ? ok(null) : fail("too_early");
}
