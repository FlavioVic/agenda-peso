import type { Day, DayStarts, Minutes, Slot } from "@/application/contracts";
import { compareSlots } from "@/domain/scheduling/time";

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
