/**
 * O domínio trabalha com um dia civil ("2027-03-15") e minutos desde a meia-noite,
 * sempre no fuso do consultório. Só a borda com o banco usa instantes (Date).
 */
export type Day = string;
export type Minutes = number;

export const TIME_ZONE = "America/Sao_Paulo";
export const DAY_MINUTES = 1440;

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const asUtc = (day: Day) => new Date(`${day}T00:00:00Z`);

export function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !DAY_PATTERN.test(value)) return false;
  const date = asUtc(value);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function addDays(day: Day, amount: number): Day {
  const date = asUtc(day);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

/** 0 é domingo, como em Date.getDay(). */
export const weekdayOf = (day: Day) => asUtc(day).getUTCDay();

export const diffDays = (a: Day, b: Day) => Math.round((asUtc(a).getTime() - asUtc(b).getTime()) / 86_400_000);

export const mondayOf = (day: Day) => addDays(day, -((weekdayOf(day) + 6) % 7));

const localParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function fromInstant(instant: Date): { day: Day; minutes: Minutes } {
  const parts = Object.fromEntries(localParts.formatToParts(instant).map((part) => [part.type, part.value]));
  return {
    day: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function toInstant(day: Day, minutes: Minutes): Date {
  const wanted = asUtc(day).getTime() + minutes * 60_000;
  const shown = fromInstant(new Date(wanted));
  const offset = asUtc(shown.day).getTime() + shown.minutes * 60_000 - wanted;
  return new Date(wanted - offset);
}

/** Minutos entre `now` e o horário informado. Negativo quando já passou. */
export const minutesUntil = (day: Day, minutes: Minutes, now: Date) =>
  Math.floor((toInstant(day, minutes).getTime() - now.getTime()) / 60_000);

export const formatTime = (minutes: Minutes) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

export function parseTime(value: string): Minutes | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

const formatDay = (day: Day, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", ...options }).format(asUtc(day));

export function formatLongDay(day: Day) {
  const text = formatDay(day, { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const formatShortDay = (day: Day) => formatDay(day, { day: "2-digit", month: "2-digit" });
export const formatMonth = (month: string) => formatDay(`${month}-01`, { month: "long", year: "numeric" });

export function formatDuration(minutes: Minutes) {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} h${rest ? ` ${rest} min` : ""}`;
}

export const WEEKDAYS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;

/** Meia-noite local do dia corrente no consultório, para contas de idade. */
export function todayAsDate(now = new Date()): Date {
  const [year, month, day] = fromInstant(now).day.split("-").map(Number) as [number, number, number];
  return new Date(year, month - 1, day);
}
