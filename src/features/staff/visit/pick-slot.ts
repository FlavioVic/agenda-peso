import type { Day, DayStarts, Minutes, Slot } from "@/application/contracts";
import { addDays, daysBetween, weekdayOf } from "@/domain/scheduling/time";

/** Os prazos de retorno do consultório. */
export const RETURNS = [15, 30, 60] as const;
/** Quem vem às terças volta numa terça: em volta do prazo sempre cabe o mesmo dia da semana. */
const AROUND = 4;

/** Os dias que interessam para um retorno daqui a tantos dias. */
export const daysAround = (from: Day, after: number) => ({ from: addDays(from, after - AROUND), days: 2 * AROUND + 1 });

/**
 * A hora que já vem escolhida: a mesma de hoje, no mesmo dia da semana. Se não houver, a mesma hora no dia mais perto
 * do prazo; e só então a hora livre mais próxima.
 */
export function suggest(days: DayStarts[], target: Day, like: Slot): Slot | null {
  const distance = ({ day, start }: Slot) => {
    const isSameWeekday = weekdayOf(day) === weekdayOf(like.day);
    return (start === like.start ? 0 : 1000) + (isSameWeekday ? 0 : 100) + Math.abs(daysBetween(target, day));
  };
  const nearest = days.flatMap(({ day, starts }) => {
    const start = nearestStart(starts, like.start);
    return start === null ? [] : [{ day, start }];
  });
  return nearest.sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

export const nearestStart = (starts: Minutes[], wanted: Minutes): Minutes | null =>
  starts.reduce<Minutes | null>(
    (best, start) => (best === null || Math.abs(start - wanted) < Math.abs(best - wanted) ? start : best),
    null,
  );

const NOON = 12 * 60;
const EVENING = 18 * 60;

/** A mesma hora sozinha na frente; o resto por parte do dia. */
export function groupStarts(starts: Minutes[], same: Minutes) {
  const others = starts.filter((start) => start !== same);
  return {
    same: starts.filter((start) => start === same),
    morning: others.filter((start) => start < NOON),
    afternoon: others.filter((start) => start >= NOON && start < EVENING),
    evening: others.filter((start) => start >= EVENING),
  };
}
