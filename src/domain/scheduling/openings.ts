import { blocksOn, type Calendar, hoursOn } from "./agenda";
import { subtract } from "./periods";
import { addDays, compareSlots } from "./time";
import type { Day, Minutes, Slot } from "./types";

/** Férias longas cabem aqui. Depois disso, o consultório está fechado de vez. */
const MAX_DAYS_BACK = 400;

/** A primeira hora do expediente que nenhum bloqueio cobre. Nulo em dia fechado. */
export function openingOn(calendar: Calendar, day: Day): Minutes | null {
  const open = subtract(hoursOn(calendar, day), blocksOn(calendar, day));
  return open.length > 0 ? Math.min(...open.map(({ start }) => start)) : null;
}

/** Quando abriu o último dia de atendimento que já tinha começado em `until`, com o próprio minuto incluído. */
export function lastOpening(calendar: Calendar, until: Slot): Slot | null {
  for (let back = 0; back <= MAX_DAYS_BACK; back++) {
    const day = addDays(until.day, -back);
    const start = openingOn(calendar, day);
    if (start !== null && compareSlots({ day, start }, until) <= 0) return { day, start };
  }
  return null;
}
