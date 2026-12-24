import type { Day, Minutes, Slot, TodayView } from "@/application/contracts";

export type Moment =
  /** Ainda vem. `minutes` só quando é hoje: para amanhã, contar minutos não diz nada. */
  | { name: "ahead"; minutes: Minutes | null }
  /** A pessoa está do lado, olhando para a mesma tela. */
  | { name: "started"; minutes: Minutes }
  | { name: "nothing" };

/**
 * Em que pé está a próxima consulta. A conta é do relógio da tela, e não da hora em que os dados chegaram: o que é de
 * saúde some no minuto em que a consulta começa, mesmo sem rede.
 */
export function momentOf(next: TodayView["next"], now: Slot): Moment {
  if (!next) return { name: "nothing" };
  const { day, start } = next.appointment;
  if (day > now.day) return { name: "ahead", minutes: null };
  const minutes = day < now.day ? 0 : start - now.start;
  return minutes > 0 ? { name: "ahead", minutes } : { name: "started", minutes: -minutes };
}

/** De quanto em quanto a tela confere se alguém marcou, cancelou ou respondeu. */
const CHECK_EVERY: Minutes = 5;

/**
 * Muda quando a tela precisa buscar tudo de novo: virou o dia, uma consulta começou ou acabou, ou passaram uns
 * minutos.
 */
export function freshness({ items, next }: Pick<TodayView, "items" | "next">, now: Slot): string {
  const passed = (day: Day, minute: Minutes) => day < now.day || (day === now.day && minute <= now.start);
  const edges = [...items, ...(next ? [next.appointment] : [])];
  const count = edges.reduce(
    (total, { day, start, end }) => total + Number(passed(day, start)) + Number(passed(day, end)),
    0,
  );
  return [now.day, count, Math.floor(now.start / CHECK_EVERY)].join(" ");
}
