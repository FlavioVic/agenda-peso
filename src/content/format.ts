import type { Day, Minutes, Slot } from "@/domain/scheduling/types";

// Tabelas próprias, e não `Intl`: servidor e navegador podem trazer versões diferentes dele, e a tela piscaria.
export const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;
const MONTHS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

const DAY_LENGTH = 86_400_000;
const time = (day: Day) => Date.parse(`${day}T00:00:00Z`);

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** "terça" */
export const weekday = (day: Day) => WEEKDAYS[new Date(time(day)).getUTCDay()] ?? "";

/** "12 de janeiro" */
export function dateOf(day: Day) {
  const date = new Date(time(day));
  return `${date.getUTCDate() === 1 ? "1º" : date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]}`;
}

/** "12 de janeiro de 2027", para o que pode ser de outro ano. */
export const fullDate = (day: Day) => `${dateOf(day)} de ${day.slice(0, 4)}`;

/** "terça, 12 de janeiro" */
export const longDay = (day: Day) => `${weekday(day)}, ${dateOf(day)}`;

/** "10h30", "9h" */
export function clock(minutes: Minutes) {
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h${rest === 0 ? "" : String(rest).padStart(2, "0")}`;
}

/** "terça, 10h30": cabe num botão. */
export const shortSlot = ({ day, start }: Slot) => `${weekday(day)}, ${clock(start)}`;

/** "terça, 12/1, 10h30": cabe num botão e não deixa dúvida de qual terça. */
export const datedSlot = ({ day, start }: Slot) =>
  `${weekday(day)}, ${Number(day.slice(8))}/${Number(day.slice(5, 7))}, ${clock(start)}`;

/** "terça, 12 de janeiro, 10h30" */
export const longSlot = ({ day, start }: Slot) => `${longDay(day)}, ${clock(start)}`;

/** "às 10h30", "à 1h05" */
export const atClock = (minutes: Minutes) => `${minutes >= 60 && minutes < 120 ? "à" : "às"} ${clock(minutes)}`;

/** "terça, 12 de janeiro, às 10h30": no meio de uma frase, como se fala. */
export const spokenSlot = ({ day, start }: Slot) => `${longDay(day)}, ${atClock(start)}`;

/** "hoje", "amanhã" ou "terça, 12 de janeiro" */
export function nearDay(day: Day, today: Day) {
  const distance = (time(day) - time(today)) / DAY_LENGTH;
  return distance === 0 ? "hoje" : distance === 1 ? "amanhã" : longDay(day);
}

/** "Hoje, 9h28", "Ontem, 8h25", "Segunda, 14h": o que já aconteceu, na última semana. */
export function recentSlot({ day, start }: Slot, today: Day) {
  const ago = (time(today) - time(day)) / DAY_LENGTH;
  return `${ago === 0 ? "Hoje" : ago === 1 ? "Ontem" : capitalize(weekday(day))}, ${clock(start)}`;
}

/** "40 min", "1 hora", "1h30", "24 horas", "2 dias" */
export function duration(minutes: Minutes) {
  if (minutes < 60) return `${minutes} min`;
  if (minutes % 60 !== 0) return clock(minutes);
  if (minutes > 1440 && minutes % 1440 === 0) return `${minutes / 1440} dias`;
  return count(minutes / 60, "hora", "horas");
}

export const count = (amount: number, one: string, many: string) => `${amount} ${amount === 1 ? one : many}`;

/** "leite, ovo e soja" */
export const listed = (items: string[]) =>
  items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} e ${items.at(-1)}`;
