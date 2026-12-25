import { instantOf } from "@/domain/scheduling/time";
import type { AgendaRules, Block, Day, Instant, Minutes } from "@/domain/scheduling/types";

export const at = (hours: number, minutes = 0): Minutes => hours * 60 + minutes;
/** `moment("2027-03-15", 10, 30)`: esse dia às 10h30, no relógio do consultório. */
export const moment = (day: Day, hours: number, minutes = 0): Instant => instantOf({ day, start: at(hours, minutes) });

/** 15 de março de 2027 é uma segunda-feira. */
export const MONDAY = "2027-03-15";
export const TUESDAY = "2027-03-16";
export const WEDNESDAY = "2027-03-17";
export const LAST_FRIDAY = "2027-03-12";

const office = [
  { start: at(8), end: at(12) },
  { start: at(13, 30), end: at(18) },
];

/** Segunda a sexta, das 8h às 12h e das 13h30 às 18h. */
export const rules: AgendaRules = {
  weekHours: [[], office, office, office, office, office, []],
  kinds: {
    first: { durationMinutes: 60, modes: ["in_person", "online"] },
    return: { durationMinutes: 30, modes: ["in_person", "online"] },
  },
  bufferMinutes: 0,
  noticeMinutes: at(24),
  changeNoticeMinutes: at(24),
  horizonDays: 60,
  closesOnHolidays: true,
};

export const block = (fromDay: Day, change: Partial<Block> = {}): Block => ({
  id: `bloqueio ${fromDay}`,
  fromDay,
  toDay: fromDay,
  start: 0,
  end: 1440,
  reason: "Curso",
  source: "manual",
  ...change,
});
/** Como os casos de uso gravam: cada bloqueio com a chave da tentativa. */
export const keyed = (made: Block) => ({ ...made, idempotencyKey: `chave de ${made.id}` });
export const holiday = (day: Day) => block(day, { source: "holiday", reason: "Feriado" });
