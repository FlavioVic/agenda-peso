import type { DayAgenda, Minutes, StaffAppointment } from "@/application/contracts";
import { overlaps, subtract } from "@/domain/scheduling/periods";
import type { Period } from "@/domain/scheduling/types";

/** Folga menor que isto é o intervalo entre duas consultas, e não uma hora livre. */
const SHORTEST_GAP: Minutes = 20;

export type DayLine = Period & { isPast: boolean } & (
    { type: "visit"; appointment: StaffAppointment } | { type: "free" } | { type: "block"; id: string; reason: string }
  );

/** Onde o fio da hora de agora está: dentro da linha `index`, já andado `progress` dela, ou antes dela. */
export interface NowMark {
  index: number;
  progress: number | null;
}

export interface DayPlan {
  lines: DayLine[];
  now: NowMark | null;
}

/** O dia em linhas, na ordem do relógio. `now` nulo quando o dia mostrado não é hoje. */
export function planDay({ hours, items, blocks }: DayAgenda, now: Minutes | null): DayPlan {
  const isPast = ({ end }: Period) => now !== null && end <= now;
  const visits = items.map((appointment): DayLine => {
    const { start, end } = appointment;
    return { type: "visit", start, end, isPast: isPast({ start, end }), appointment };
  });
  // Bloqueio de dia inteiro vai de zero a zero: só interessa o pedaço dentro do expediente.
  const closed = blocks.flatMap(({ id, reason, ...block }) => {
    const inside = hours.filter((period) => overlaps(period, block));
    if (inside.length === 0) return [];
    const start = Math.max(block.start, Math.min(...inside.map((period) => period.start)));
    const end = Math.min(block.end, Math.max(...inside.map((period) => period.end)));
    return [{ type: "block" as const, start, end, isPast: isPast({ start, end }), id, reason }];
  });
  // Hora livre que já passou não serve para nada: sai, e o dia encolhe.
  const free = subtract(hours, [...items, ...blocks])
    .filter(({ start, end }) => end - start >= SHORTEST_GAP && !isPast({ start, end }))
    .map((period): DayLine => ({ type: "free", isPast: false, ...period }));

  const lines = [...visits, ...closed, ...free].sort((a, b) => a.start - b.start || a.end - b.end);
  return { lines, now: now === null ? null : markNow(lines, now) };
}

function markNow(lines: DayLine[], now: Minutes): NowMark {
  // Encaixe em cima de bloqueio: quem está sendo atendido manda.
  const current = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.start <= now && now < line.end)
    .sort((a, b) => Number(b.line.type === "visit") - Number(a.line.type === "visit"))[0];
  if (current) {
    const { line, index } = current;
    return { index, progress: (now - line.start) / (line.end - line.start) };
  }
  const next = lines.findIndex(({ start }) => start > now);
  return { index: next === -1 ? lines.length : next, progress: null };
}
