import type { Settings } from "@/application/ports";
import type { Agenda, Booked } from "@/domain/scheduling/agenda";
import { staffDays } from "@/domain/scheduling/availability";
import { nationalHolidays } from "@/domain/scheduling/holidays";
import { openingOn } from "@/domain/scheduling/openings";
import { addDays, compareSlots, DAY_MINUTES, instantOf, slotAt, weekdayOf } from "@/domain/scheduling/time";
import type { Block, Day, Instant, Minutes, Period, Slot, VisitKind } from "@/domain/scheduling/types";
import { fixtureId } from "./ids";
import { practiceSettings } from "./practice";
import { createWorkdays, type Workdays } from "./workdays";

const [SOONEST, LATEST] = [40, 70];
const DAYS_BACK = 260;
const DAYS_AHEAD = 60;
const PAUSES: Period[] = [
  { start: 12 * 60, end: 13 * 60 },
  { start: 13 * 60, end: 14 * 60 },
];

export interface Planner {
  settings: Settings;
  blocks: Block[];
  holidays: { year: number; blocks: Block[] }[];
  workday: Workdays;
  /** A primeira que ainda não aconteceu. Nada mais é marcado entre agora e ela. */
  next: Slot & { kind: VisitKind };
  /** A hora livre mais perto da pedida, no dia pedido ou no dia de atendimento seguinte que tiver uma. */
  place(wanted: { workday: number; at: Minutes; kind: VisitKind }): Slot;
  /** Encaixe: ocupa a hora que for, sem olhar o expediente. */
  hold(slot: Slot, kind: VisitKind): Slot;
}

export interface PlannerOptions {
  /** Atende hoje mesmo que seja domingo ou feriado, com o expediente de segunda. */
  opensToday?: boolean;
}

/** Quem decide se a hora está livre é o domínio, com a mesma conta que o produto faz. */
export function createPlanner(now: Instant, { opensToday = false }: PlannerOptions = {}): Planner {
  const today = slotAt(now);
  const isKept = ({ fromDay }: Block) => !(opensToday && fromDay === today.day);
  const holidays = yearsAround(today.day).map((year) => ({ year, blocks: holidayBlocks(year).filter(isKept) }));
  const settings = settingsWithRoomForNext(
    now,
    holidays.flatMap(({ blocks }) => blocks),
    opensToday ? [weekdayOf(today.day)] : [],
  );
  const agenda: Agenda = { rules: settings.rules, blocks: holidays.flatMap(({ blocks }) => blocks), appointments: [] };
  const next = findNext(agenda, now);

  const blocks = manualBlocks(createWorkdays(agenda, today.day));
  agenda.blocks.push(...blocks);
  const workday = createWorkdays(agenda, today.day);

  const duration = (kind: VisitKind) => agenda.rules.kinds[kind].durationMinutes;
  const waitEnd = { day: next.day, start: next.start + duration(next.kind) };
  const isOutsideWait = ({ day, start }: Slot, kind: VisitKind) =>
    compareSlots({ day, start: start + duration(kind) }, today) <= 0 || compareSlots({ day, start }, waitEnd) >= 0;

  const hold: Planner["hold"] = ({ day, start }, kind) => {
    const visit: Booked = { id: `${day} ${start}`, day, start, end: start + duration(kind), status: "confirmed" };
    agenda.appointments.push(visit);
    return { day, start };
  };
  hold(next, next.kind);

  const place: Planner["place"] = ({ workday: offset, at, kind }) => {
    const day = workday(offset);
    const [slot] = freeStarts(agenda, day, duration(kind))
      .map((start) => ({ day, start }))
      .filter((candidate) => isOutsideWait(candidate, kind))
      .sort((a, b) => Math.abs(a.start - at) - Math.abs(b.start - at));
    return slot ? hold(slot, kind) : place({ workday: offset + 1, at, kind });
  };

  return { settings, blocks, holidays, workday, next, place, hold };
}

function freeStarts(agenda: Agenda, day: Day, duration: Minutes): Minutes[] {
  // Para o domínio oferecer também hora que já passou, "agora" é a véspera.
  const now = instantOf({ day: addDays(day, -1), start: 0 });
  return staffDays(agenda, { now, from: day, days: 1, duration })[0]?.starts ?? [];
}

/** O almoço muda de lugar quando esconderia a próxima consulta. */
function settingsWithRoomForNext(now: Instant, blocks: Block[], openWeekdays: number[]): Settings {
  const options = PAUSES.map((pause) => practiceSettings(pause, openWeekdays));
  const hasRoom = ({ rules }: Settings) => soonStarts({ rules, blocks, appointments: [] }, now, "return").length > 0;
  return options.find(hasRoom) ?? options[0]!;
}

function soonStarts(agenda: Agenda, now: Instant, kind: VisitKind): Minutes[] {
  const { day, start } = slotAt(now);
  return freeStarts(agenda, day, agenda.rules.kinds[kind].durationMinutes).filter(
    (candidate) => start + SOONEST <= candidate && candidate <= start + LATEST,
  );
}

function findNext(agenda: Agenda, now: Instant): Planner["next"] {
  const { day, start: minute } = slotAt(now);
  // Conforme o dia e a hora, a próxima é primeira consulta ou retorno: as duas situações precisam aparecer.
  const preferred = (Number(day.slice(-2)) + Math.floor(minute / 60)) % 2 === 0 ? "first" : "return";
  for (const kind of [preferred, "return"] as const) {
    const [start] = soonStarts(agenda, now, kind);
    if (start !== undefined) return { day, start, kind };
  }
  const workday = createWorkdays(agenda, day);
  const openings = [0, 1].map((offset) => ({ day: workday(offset), start: openingOn(agenda, workday(offset))! }));
  const opening = openings.find((slot) => compareSlots(slot, { day, start: minute }) > 0)!;
  return { ...opening, kind: preferred };
}

const holidayBlocks = (year: number): Block[] =>
  nationalHolidays(year).map((holiday) => ({
    ...holiday,
    id: fixtureId("block", Number(holiday.fromDay.replaceAll("-", ""))),
  }));

function yearsAround(day: Day): number[] {
  const [from, to] = [addDays(day, -DAYS_BACK), addDays(day, DAYS_AHEAD)].map((edge) => Number(edge.slice(0, 4)));
  return Array.from({ length: to! - from! + 1 }, (_, index) => from! + index);
}

function manualBlocks(workday: Workdays): Block[] {
  const block = (number: number, day: Day, period: Period, reason: string): Block => {
    return { id: fixtureId("block", number), fromDay: day, toDay: day, ...period, reason, source: "manual" };
  };
  return [
    block(1, workday(3), { start: 14 * 60, end: 16 * 60 }, "Dentista"),
    block(2, workday(10), { start: 0, end: DAY_MINUTES }, "Congresso de nutrição"),
  ];
}
