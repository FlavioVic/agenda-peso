import type { Day, DayStarts, Minutes, Slot } from "@/application/contracts";
import { booking } from "@/content/booking";
import { addDays, compareSlots, weekdayOf } from "@/domain/scheduling/time";
import type { DayOption, HourGroup } from "@/features/ui";

const NOON = 12 * 60;
const EVENING = 18 * 60;
/** Três linhas de horas se leem de uma vez. Daí em diante, "Manhã" e "Tarde" poupam a procura. */
const AT_A_GLANCE = 12;

/** O dia nasce escolhido, a hora não. */
export interface Choice {
  day: Day | null;
  start: Minutes | null;
}

export const startsOn = (days: readonly DayStarts[], day: Day | null) =>
  days.find((option) => option.day === day)?.starts ?? [];

/** Sem a hora em que a consulta já está: mudar para ela não muda nada. */
export const without = (days: readonly DayStarts[], slot: Slot): DayStarts[] =>
  days
    .map(({ day, starts }) => ({ day, starts: starts.filter((start) => compareSlots({ day, start }, slot) !== 0) }))
    .filter(({ starts }) => starts.length > 0);

/** A hora perdida continua no lugar, apagada: a pessoa entende o que houve. */
export const withLost = (days: readonly DayStarts[], lost: readonly Slot[]): DayStarts[] =>
  lost.reduce<DayStarts[]>(
    (kept, { day, start }) => {
      const starts = startsOn(kept, day);
      if (starts.includes(start)) return kept;
      const whole = { day, starts: [...starts, start].sort((a, b) => a - b) };
      return [...kept.filter((option) => option.day !== day), whole].sort((a, b) => (a.day < b.day ? -1 : 1));
    },
    [...days],
  );

/** O mesmo dia, se ainda tem hora: quem muda costuma mudar pouco. Senão, o primeiro. */
export const firstDay = (days: readonly DayStarts[], from: Day): Day | null =>
  (days.find(({ day }) => day === from) ?? days[0])?.day ?? null;

/** A hora continua escolhida quando existe também no outro dia. */
export const changeDay = (days: readonly DayStarts[], { start }: Choice, day: Day): Choice => ({
  day,
  start: start !== null && startsOn(days, day).includes(start) ? start : null,
});

/** Do primeiro dia livre ao último. Dia de atendimento sem vaga fica no lugar dele, apagado. */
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

export function byPeriod(starts: readonly Minutes[]): HourGroup[] {
  if (starts.length <= AT_A_GLANCE) return [{ label: "", starts }];
  const { morning, afternoon, evening } = booking.time.periods;
  return [
    { label: morning, starts: starts.filter((start) => start < NOON) },
    { label: afternoon, starts: starts.filter((start) => start >= NOON && start < EVENING) },
    { label: evening, starts: starts.filter((start) => start >= EVENING) },
  ];
}
