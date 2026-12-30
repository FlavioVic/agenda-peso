import { addDays, instantOf, slotAt } from "../scheduling/time";
import type { Instant, Minutes } from "../scheduling/types";

const FROM: Minutes = 8 * 60;
const UNTIL: Minutes = 20 * 60;

/** Entre 20h e 8h o vencimento passa para as 8h seguintes. É só o vencimento: nenhum botão depende disto. */
export function toDaytime(instant: Instant): Instant {
  const { day, start } = slotAt(instant);
  if (start >= UNTIL) return instantOf({ day: addDays(day, 1), start: FROM });
  return start < FROM ? instantOf({ day, start: FROM }) : instant;
}

export const isDaytime = (minutes: Minutes) => FROM <= minutes && minutes < UNTIL;

/** Para o que não pode mudar de dia: a hora fica, se for de dia, ou vai para as 8h desse mesmo dia. */
export const daytimeOfSameDay = (minutes: Minutes): Minutes => (isDaytime(minutes) ? minutes : FROM);
