import type { Minutes, Slot, StaffAppointment } from "@/application/contracts";

type Timed = Pick<StaffAppointment, "day" | "start" | "end" | "status">;

/** Minutos até começar, negativos depois que começou. Nulo em outro dia e depois que acabou: contar não diz nada. */
export function minutesUntil({ day, start, end, status }: Timed, now: Slot): Minutes | null {
  if (status !== "confirmed" || day !== now.day || now.start >= end) return null;
  return start - now.start;
}

/** De 0 a 1, quanto da consulta já passou. Nulo fora dela. */
export function progressOf(appointment: Timed, now: Slot): number | null {
  const until = minutesUntil(appointment, now);
  return until === null || until > 0 ? null : -until / (appointment.end - appointment.start);
}
