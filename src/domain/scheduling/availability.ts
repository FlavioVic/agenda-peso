import { type Agenda, type DaySchedule, scheduleOn } from "./agenda";
import { overlaps } from "./periods";
import { addDays, addMinutes, compareSlots, slotAt } from "./time";
import type { Day, DayStarts, Instant, Minutes, Slot } from "./types";

export interface Search {
  now: Instant;
  duration: Minutes;
  /** A consulta que está mudando de hora: ela não cruza consigo mesma. */
  ignoreId?: string;
}

/** De quantos em quantos minutos uma consulta pode começar. */
const GRID: Minutes = 30;

function startsOn({ hours, items, blocks }: DaySchedule, duration: Minutes, buffer: Minutes, ignoreId?: string) {
  const visits = items
    .filter(({ id }) => id !== ignoreId)
    .map(({ start, end }) => ({ start: start - buffer, end: end + buffer }));
  const taken = [...blocks, ...visits];
  // O fim de cada consulta também é um começo possível. Sem isso, uma de 45 minutos deixaria buraco na agenda.
  const afterEach = visits.map(({ end }) => end);
  const starts = hours.flatMap((period) => {
    const grid: Minutes[] = [];
    for (let start = period.start; start < period.end; start += GRID) grid.push(start);
    return [...grid, ...afterEach].filter((start) => {
      const visit = { start, end: start + duration };
      return start >= period.start && visit.end <= period.end && !taken.some((other) => overlaps(other, visit));
    });
  });
  return [...new Set(starts)].sort((a, b) => a - b);
}

/** O primeiro minuto inteiro depois da antecedência. Hora que já começou nunca vale. */
function earliest(now: Instant, notice: Minutes): Slot {
  const limit = addMinutes(now, Math.max(1, notice));
  const slot = slotAt(limit);
  return limit.endsWith(":00.000Z") ? slot : slotAt(addMinutes(limit, 1));
}

function openDays(agenda: Agenda, search: Search, from: Day, to: Day, notice: Minutes): DayStarts[] {
  const first = earliest(search.now, notice);
  const days: DayStarts[] = [];
  for (let day = from > first.day ? from : first.day; day <= to; day = addDays(day, 1)) {
    const starts = startsOn(scheduleOn(agenda, day), search.duration, agenda.rules.bufferMinutes, search.ignoreId);
    const open = starts.filter((start) => compareSlots({ day, start }, first) >= 0);
    if (open.length > 0) days.push({ day, starts: open });
  }
  return days;
}

const horizon = ({ rules }: Agenda, now: Instant) => addDays(slotAt(now).day, rules.horizonDays);

/** O que o paciente pode marcar: respeita a antecedência e a janela aberta. Só dias com hora livre. */
export const patientDays = (agenda: Agenda, search: Search): DayStarts[] =>
  openDays(agenda, search, slotAt(search.now).day, horizon(agenda, search.now), agenda.rules.noticeMinutes);

/** Confere de novo, na hora de gravar, uma escolha feita minutos antes. */
export const isOpenToPatient = (agenda: Agenda, { day, start }: Slot, search: Search) =>
  day <= horizon(agenda, search.now) &&
  openDays(agenda, search, day, day, agenda.rules.noticeMinutes).some(({ starts }) => starts.includes(start));

/** O que o painel oferece: ignora a antecedência e a janela aberta. */
export const staffDays = (
  agenda: Agenda,
  { from, days, ...search }: Search & { from: Day; days: number },
): DayStarts[] => openDays(agenda, search, from, addDays(from, days - 1), 0);
