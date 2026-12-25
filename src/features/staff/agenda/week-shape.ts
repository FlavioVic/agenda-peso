import type { Day, DayAgenda, Minutes, StaffAppointment, WeekView } from "@/application/contracts";
import { overlaps, subtract } from "@/domain/scheduling/periods";
import { DAY_MINUTES, weekdayOf } from "@/domain/scheduling/time";
import type { Block, Period } from "@/domain/scheduling/types";

const HOUR = 60;
/** Semana sem expediente nenhum também precisa de um tamanho. */
const USUAL: Period = { start: 8 * HOUR, end: 18 * HOUR };
/** Vão menor que isto é o intervalo entre duas consultas: nada cabe nele. */
const SHORTEST_GAP: Minutes = 15;

export type Cell = Period &
  (
    | { type: "visit"; appointment: StaffAppointment; isBlocked: boolean }
    | { type: "block"; block: Block }
    /** Vazio dentro do expediente. */
    | { type: "free" }
    /** Vazio fora dele: almoço, antes de abrir, depois de fechar. Encaixe também cabe aqui. */
    | { type: "closed" }
  );

export interface WeekShape {
  days: DayAgenda[];
  /** Da primeira à última hora que alguma coluna usa, em horas cheias. */
  range: Period;
  /** A consulta mais curta da semana. É ela que decide a altura de uma hora. */
  shortest: Minutes;
}

const isWeekend = (day: Day) => weekdayOf(day) % 6 === 0;

/** Cinco colunas, e o fim de semana só quando ele atende ou tem alguém marcado. */
const isShown = ({ day, hours, items }: DayAgenda) => !isWeekend(day) || hours.length > 0 || items.length > 0;

/** `extra` é o que ainda não foi gravado: o encaixe das 7h precisa aparecer antes de existir. */
export function shapeOf({ days, durations }: Pick<WeekView, "days" | "durations">, extra: Period | null = null) {
  const shown = days.filter(isShown);
  const used = [...shown.flatMap(({ hours, items }) => [...hours, ...items]), ...(extra ? [extra] : [])];
  const all = used.length > 0 ? used : [USUAL];
  const range = {
    start: Math.floor(Math.min(...all.map(({ start }) => start)) / HOUR) * HOUR,
    end: Math.min(DAY_MINUTES, Math.ceil(Math.max(...all.map(({ end }) => end)) / HOUR) * HOUR),
  };
  const lengths = shown.flatMap(({ items }) => items.map(({ start, end }) => end - start));
  return { days: shown, range, shortest: Math.min(...lengths, durations.first, durations.return) } satisfies WeekShape;
}

const clip = (period: Period, range: Period): Period => ({
  start: Math.max(period.start, range.start),
  end: Math.min(period.end, range.end),
});

/** Tudo o que se vê e se toca numa coluna, na ordem do relógio. A consulta vem por cima do bloqueio. */
export function cellsOf({ hours, items, blocks }: DayAgenda, range: Period): Cell[] {
  const taken = [...items, ...blocks];
  const empty = (type: "free" | "closed", periods: Period[]): Cell[] =>
    subtract(periods, type === "free" ? taken : [...taken, ...hours])
      .filter(({ start, end }) => end - start >= SHORTEST_GAP)
      .map((period) => ({ type, ...period }));
  const cells: Cell[] = [
    ...blocks
      .filter((block) => overlaps(block, range))
      .map((block): Cell => ({ type: "block", block, ...clip(block, range) })),
    ...empty("free", hours),
    ...empty("closed", [range]),
    ...items.map((appointment): Cell => {
      const { start, end } = appointment;
      const isBlocked = blocks.some((block) => overlaps(block, appointment));
      return { type: "visit", start, end, appointment, isBlocked };
    }),
  ];
  return cells.sort((a, b) => a.start - b.start || Number(a.type === "visit") - Number(b.type === "visit"));
}

/** De quanto em quanto o encaixe começa quando se toca no vazio. No painel dá para escrever qualquer hora. */
const STEP: Minutes = 30;

/** Onde o encaixe começa: a meia hora que foi tocada, sem sair do vazio e sem passar por cima da consulta seguinte. */
export function startIn(gap: Period, touched: Minutes, duration: Minutes): Minutes {
  const step = Math.max(gap.start, Math.floor(touched / STEP) * STEP);
  const latest = gap.end - duration;
  return latest >= gap.start ? Math.min(step, latest) : gap.start;
}

/** O primeiro vazio do expediente, para quem abre "Encaixar" sem ter tocado numa hora. */
export function firstOpening(days: DayAgenda[], now: { day: Day; start: Minutes }, duration: Minutes) {
  for (const agenda of days) {
    if (agenda.day < now.day) continue;
    const from = agenda.day === now.day ? Math.ceil(now.start / STEP) * STEP : 0;
    const gaps = subtract(agenda.hours, [...agenda.items, ...agenda.blocks, { start: 0, end: from }]);
    const gap = gaps.find(({ start, end }) => end - start >= duration);
    if (gap) return { day: agenda.day, start: gap.start };
  }
  return null;
}
