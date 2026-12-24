import type { Agenda, Booked } from "@/domain/scheduling/agenda";
import { instantOf } from "@/domain/scheduling/time";
import type { AgendaRules, Block, Day, Minutes } from "@/domain/scheduling/types";

export const at = (hours: number, minutes = 0): Minutes => hours * 60 + minutes;
export const moment = (day: Day, start: Minutes) => instantOf({ day, start });

export const MONDAY = "2027-03-15";
const morning = { start: at(8), end: at(12) };
const afternoon = { start: at(13, 30), end: at(18) };

/** Segunda a sexta, das 8h às 12h e das 13h30 às 18h. */
export const rules: AgendaRules = {
  weekHours: [[], ...Array.from({ length: 5 }, () => [morning, afternoon]), []],
  kinds: {
    first: { durationMinutes: 60, modes: ["in_person", "online"] },
    return: { durationMinutes: 30, modes: ["in_person", "online"] },
  },
  bufferMinutes: 0,
  noticeMinutes: 1440,
  changeNoticeMinutes: 1440,
  horizonDays: 60,
  closesOnHolidays: true,
};

export const booked = (day: Day, start: Minutes, end: Minutes, change: Partial<Booked> = {}): Booked => ({
  id: `${day} ${start}`,
  day,
  start,
  end,
  status: "confirmed",
  ...change,
});

export const block = (fromDay: Day, change: Partial<Block> = {}): Block => ({
  id: `${fromDay} bloqueio`,
  fromDay,
  toDay: fromDay,
  start: 0,
  end: 1440,
  reason: "Curso",
  source: "manual",
  ...change,
});

export const holiday = (day: Day) => block(day, { reason: "Feriado", source: "holiday" });

export const agenda = ({
  rules: change,
  ...rest
}: Partial<Omit<Agenda, "rules">> & { rules?: Partial<AgendaRules> } = {}): Agenda => ({
  appointments: [],
  blocks: [],
  ...rest,
  rules: { ...rules, ...change },
});
