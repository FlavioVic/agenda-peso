import { weekdayOf } from "./time";
import type { AgendaRules, AppointmentStatus, Block, Day, Period, Slot } from "./types";

/** O pouco que a agenda precisa saber de uma consulta. O registro inteiro serve no lugar dela. */
export interface Booked extends Slot, Period {
  id: string;
  status: AppointmentStatus;
}

/** Quando o consultório atende. `blocks` precisa cobrir os dias perguntados. */
export interface Calendar {
  rules: AgendaRules;
  blocks: Block[];
}

export interface Agenda<Item extends Booked = Booked> extends Calendar {
  /** Em qualquer situação: a cancelada é ignorada aqui, e ninguém precisa lembrar de filtrar. */
  appointments: Item[];
}

export interface DaySchedule<Item extends Booked = Booked> {
  day: Day;
  hours: Period[];
  items: Item[];
  blocks: Block[];
}

export const hoursOn = ({ rules }: Calendar, day: Day): Period[] => rules.weekHours[weekdayOf(day)] ?? [];

export const blocksOn = ({ rules, blocks }: Calendar, day: Day): Block[] =>
  blocks.filter(
    ({ fromDay, toDay, source }) => fromDay <= day && day <= toDay && (source === "manual" || rules.closesOnHolidays),
  );

/** Tudo o que ocupa um dia, em ordem de hora. */
export const scheduleOn = <Item extends Booked>(agenda: Agenda<Item>, day: Day): DaySchedule<Item> => ({
  day,
  hours: hoursOn(agenda, day),
  items: agenda.appointments
    .filter((item) => item.day === day && item.status !== "cancelled")
    .sort((a, b) => a.start - b.start),
  blocks: blocksOn(agenda, day),
});
