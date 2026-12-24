import type { Day, Instant, Minutes, Slot } from "./types";

export const TIME_ZONE = "America/Sao_Paulo";
export const DAY_MINUTES: Minutes = 1440;

const MINUTE = 60_000;
const DAY = DAY_MINUTES * MINUTE;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** O dia civil como se fosse em UTC. Serve só para contar dias, que assim têm sempre 24 h. */
const utc = (day: Day) => Date.parse(`${day}T00:00:00Z`);
const dayOf = (time: number): Day => new Date(time).toISOString().slice(0, 10);

/** Fora disto ninguém nasceu nem marca consulta, e a conta de dias sairia do que o banco aceita. */
const FIRST_DAY: Day = "1900-01-01";
const LAST_DAY: Day = "2199-12-31";

export function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !DAY_PATTERN.test(value)) return false;
  if (value < FIRST_DAY || value > LAST_DAY) return false;
  const time = utc(value);
  return !Number.isNaN(time) && dayOf(time) === value;
}

export const addDays = (day: Day, amount: number): Day => dayOf(utc(day) + amount * DAY);

export const daysBetween = (from: Day, to: Day) => (utc(to) - utc(from)) / DAY;

/** 0 é domingo, como as posições de `weekHours`. */
export const weekdayOf = (day: Day) => new Date(utc(day)).getUTCDay();

export const mondayOf = (day: Day): Day => addDays(day, -((weekdayOf(day) + 6) % 7));

/** Anos completos. Quem nasceu em 29 de fevereiro faz aniversário em 1º de março nos anos comuns. */
export function ageOn(birth: Day, today: Day) {
  const years = Number(today.slice(0, 4)) - Number(birth.slice(0, 4));
  return today.slice(5) < birth.slice(5) ? years - 1 : years;
}

export const compareSlots = (a: Slot, b: Slot) => (a.day === b.day ? a.start - b.start : a.day < b.day ? -1 : 1);

export const addMinutes = (instant: Instant, minutes: Minutes): Instant =>
  new Date(Date.parse(instant) + minutes * MINUTE).toISOString();

const wallClock = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

function localSlot(time: number): Slot {
  const parts = Object.fromEntries(wallClock.formatToParts(time).map(({ type, value }) => [type, value]));
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    start: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

/** Dia e minuto que o relógio do consultório mostra nesse momento. */
export const slotAt = (instant: Instant): Slot => localSlot(Date.parse(instant));

export function instantOf({ day, start }: Slot): Instant {
  const wanted = utc(day) + start * MINUTE;
  let time = wanted;
  // O fuso depende do momento que se procura. A segunda volta acerta a madrugada em que o relógio mudou.
  for (let round = 0; round < 2; round++) {
    const shown = localSlot(time);
    time += wanted - (utc(shown.day) + shown.start * MINUTE);
  }
  return new Date(time).toISOString();
}
