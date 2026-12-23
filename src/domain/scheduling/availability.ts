import { addDays, type Day, type Minutes, minutesUntil, weekdayOf } from "./time";

export interface Interval {
  start: Minutes;
  end: Minutes;
}

export interface BookedInterval extends Interval {
  id: string;
  day: Day;
}

/** Vale para cada dia entre `fromDay` e `toDay`, na mesma faixa de horário. */
export interface Block extends Interval {
  fromDay: Day;
  toDay: Day;
}

export interface Rules {
  /** Períodos de atendimento por dia da semana (0 é domingo). */
  hours: Record<number, Interval[]>;
  bufferMinutes: number;
  minNoticeMinutes: number;
  changeNoticeMinutes: number;
  horizonDays: number;
}

export interface Agenda {
  rules: Rules;
  booked: BookedInterval[];
  blocks: Block[];
}

interface SlotOptions {
  now: Date;
  /** Antecedência mínima. Horários que já começaram nunca aparecem. */
  noticeMinutes?: number;
  /** Consulta a desconsiderar: ao remarcar, ela não conflita consigo mesma. */
  ignoreId?: string;
}

/** De quantos em quantos minutos uma consulta pode começar. */
export const SLOT_STEP = 30;

const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

export const blocksOn = <T extends Block>(blocks: T[], day: Day) => blocks.filter((block) => block.fromDay <= day && block.toDay >= day);

export function isFree(agenda: Agenda, day: Day, slot: Interval, ignoreId?: string) {
  const { bufferMinutes } = agenda.rules;
  const conflicts = agenda.booked.some(
    (item) => item.day === day && item.id !== ignoreId && slot.start < item.end + bufferMinutes && item.start < slot.end + bufferMinutes,
  );
  return !conflicts && !blocksOn(agenda.blocks, day).some((block) => overlaps(block, slot));
}

export function freeSlots(agenda: Agenda, day: Day, duration: Minutes, options: SlotOptions): Minutes[] {
  const { rules, booked } = agenda;
  const notice = Math.max(1, options.noticeMinutes ?? 0);
  const starts = new Set<Minutes>();

  for (const period of rules.hours[weekdayOf(day)] ?? []) {
    const candidates: Minutes[] = [];
    for (let start = period.start; start + duration <= period.end; start += SLOT_STEP) candidates.push(start);
    // O fim de uma consulta também é um começo possível; sem isso sobrariam buracos na agenda.
    for (const item of booked) {
      if (item.day === day && item.id !== options.ignoreId) candidates.push(item.end + rules.bufferMinutes);
    }
    for (const start of candidates) {
      const slot = { start, end: start + duration };
      const fits = start >= period.start && slot.end <= period.end;
      if (fits && minutesUntil(day, start, options.now) >= notice && isFree(agenda, day, slot, options.ignoreId)) {
        starts.add(start);
      }
    }
  }
  return [...starts].sort((a, b) => a - b);
}

export type Availability = Record<Day, Minutes[]>;

/** Dias com pelo menos um horário livre, a partir de `today`. */
export function availability(agenda: Agenda, today: Day, days: number, duration: Minutes, options: SlotOptions): Availability {
  const result: Availability = {};
  for (let offset = 0; offset <= days; offset++) {
    const day = addDays(today, offset);
    const slots = freeSlots(agenda, day, duration, options);
    if (slots.length > 0) result[day] = slots;
  }
  return result;
}

/** O paciente só remarca ou cancela sozinho até o limite definido nas regras. */
export function canPatientChange(rules: Rules, day: Day, start: Minutes, now: Date) {
  return minutesUntil(day, start, now) >= Math.max(1, rules.changeNoticeMinutes);
}
