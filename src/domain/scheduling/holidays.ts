import { addDays, DAY_MINUTES } from "./time";
import type { Block, Day } from "./types";

const FIXED = [
  ["01-01", "Confraternização Universal"],
  ["04-21", "Tiradentes"],
  ["05-01", "Dia do Trabalho"],
  ["09-07", "Independência"],
  ["10-12", "Nossa Senhora Aparecida"],
  ["11-02", "Finados"],
  ["11-15", "Proclamação da República"],
  ["11-20", "Consciência Negra"],
  ["12-25", "Natal"],
] as const;

/** Algoritmo gregoriano anônimo (Meeus, Jones e Butcher). */
export function easterSunday(year: number): Day {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Os dez nacionais, prontos para virar bloqueio. Carnaval e feriado da cidade ficam com o consultório. */
export function nationalHolidays(year: number): Omit<Block, "id">[] {
  const goodFriday = [addDays(easterSunday(year), -2), "Sexta-feira Santa"] as const;
  return [...FIXED.map(([date, reason]) => [`${year}-${date}`, reason] as const), goodFriday]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, reason]) => ({ fromDay: day, toDay: day, start: 0, end: DAY_MINUTES, reason, source: "holiday" }));
}
