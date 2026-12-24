import { addDays, addMinutes, instantOf, slotAt } from "@/domain/scheduling/time";
import type { Day, Instant, Minutes, Period, Slot } from "@/domain/scheduling/types";

const [MORNING, NIGHT]: [Minutes, Minutes] = [8 * 60, 22 * 60];

/** Alguns minutos antes de agora. De madrugada ninguém marca consulta: passa para a noite anterior. */
export function recently(now: Instant, minutesAgo: Minutes): Instant {
  const { day, start } = slotAt(addMinutes(now, -minutesAgo));
  if (MORNING <= start && start < NIGHT) return addMinutes(now, -minutesAgo);
  const evening = start < MORNING ? addDays(day, -1) : day;
  return instantOf({ day: evening, start: NIGHT - 10 - (minutesAgo % 100) });
}

/** Hora em que a pessoa mexeu no celular: varia de uma para outra, mas é sempre a mesma para cada uma. */
export const eveningOf = (day: Day, seed: number): Instant => instantOf({ day, start: 18 * 60 + ((seed * 37) % 200) });

export const endOf = ({ day, end }: Slot & Period): Instant => instantOf({ day, start: end });
