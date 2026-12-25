import { instantOf } from "@/domain/scheduling/time";
import type { Day, Instant } from "@/domain/scheduling/types";

/**
 * Toda história começa nesta segunda-feira, às 9h. Longe o bastante para o relógio de verdade nunca alcançar, e sem
 * feriado em dia de semana nos 60 dias que a agenda abre.
 */
export const TODAY: Day = "2030-09-02";

/** `at("2030-09-05", "10h30")`, na hora de São Paulo. */
export function at(day: Day, clock: string): Instant {
  const [hours, minutes] = clock.split("h");
  return instantOf({ day, start: Number(hours) * 60 + Number(minutes || 0) });
}

export const START = at(TODAY, "9h");
