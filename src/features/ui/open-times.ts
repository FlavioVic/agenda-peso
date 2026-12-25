import type { DayStarts, Minutes } from "@/application/contracts";
import { booking } from "@/content/booking";
import { addDays, weekdayOf } from "@/domain/scheduling/time";
import type { DayOption } from "./days";
import type { HourGroup } from "./hours";

/**
 * A faixa de dias, do primeiro livre ao último. Dia de atendimento sem vaga fica no lugar dele, apagado; dia da semana
 * em que o consultório nunca abre não aparece.
 */
export function strip(days: readonly DayStarts[]): DayOption[] {
  const [first, last] = [days[0], days.at(-1)];
  if (!first || !last) return [];
  const free = new Set(days.map(({ day }) => day));
  const weekdays = new Set(days.map(({ day }) => weekdayOf(day)));
  const shown: DayOption[] = [];
  for (let day = first.day; day <= last.day; day = addDays(day, 1))
    if (weekdays.has(weekdayOf(day))) shown.push({ day, isFree: free.has(day) });
  return shown;
}

const { morning, afternoon, evening } = booking.time.periods;
const NOON = 12 * 60;
const EVENING = 18 * 60;

export const partsOfDay = (starts: readonly Minutes[]): HourGroup[] => [
  { label: morning, starts: starts.filter((start) => start < NOON) },
  { label: afternoon, starts: starts.filter((start) => start >= NOON && start < EVENING) },
  { label: evening, starts: starts.filter((start) => start >= EVENING) },
];

/** Três linhas de horas se leem de uma vez. Daí em diante, "Manhã" e "Tarde" poupam a procura. */
const AT_A_GLANCE = 12;

export function byPeriod(starts: readonly Minutes[]): HourGroup[] {
  if (starts.length <= AT_A_GLANCE) return [{ label: "", starts }];
  return partsOfDay(starts);
}
