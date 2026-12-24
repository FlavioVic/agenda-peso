import type { Calendar } from "@/domain/scheduling/agenda";
import { openingOn } from "@/domain/scheduling/openings";
import { addDays } from "@/domain/scheduling/time";
import type { Day } from "@/domain/scheduling/types";

/** Conta em dias de atendimento: 0 é hoje, ou o primeiro que vier; -1 é o anterior; feriado e bloqueio não contam. */
export type Workdays = (offset: number) => Day;

export function createWorkdays(calendar: Calendar, today: Day): Workdays {
  const known = new Map<number, Day>();
  const search = (from: Day, step: 1 | -1) => {
    let day = from;
    while (openingOn(calendar, day) === null) day = addDays(day, step);
    return day;
  };
  const workday: Workdays = (offset) => {
    const step = offset < 0 ? -1 : 1;
    const day =
      known.get(offset) ?? (offset === 0 ? search(today, 1) : search(addDays(workday(offset - step), step), step));
    known.set(offset, day);
    return day;
  };
  return workday;
}
