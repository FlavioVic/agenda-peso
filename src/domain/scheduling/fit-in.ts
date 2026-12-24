import type { DaySchedule } from "./agenda";
import { overlaps, subtract } from "./periods";
import type { Minutes, Period } from "./types";

/** Fora do expediente, no intervalo entre consultas ou sobre um bloqueio. */
export type Crossing = "hours" | "buffer" | "block";

export interface FitIn {
  /** Em cima de outra consulta. Aí não entra. */
  collides: boolean;
  /** O que o encaixe atravessa. Entra assim mesmo, com um aviso para cada um. */
  crosses: Crossing[];
}

/** Recebe o dia como a Semana já o tem, então a tela avisa antes de gravar com a mesma conta do servidor. */
export function fitIn(
  { hours, items, blocks }: Pick<DaySchedule, "hours" | "blocks"> & { items: (Period & { id: string })[] },
  visit: Period,
  buffer: Minutes,
  ignoreId?: string,
): FitIn {
  const others = items.filter(({ id }) => id !== ignoreId);
  const collides = others.some((item) => overlaps(item, visit));
  const spaced = { start: visit.start - buffer, end: visit.end + buffer };
  const found: Record<Crossing, boolean> = {
    hours: subtract([visit], hours).length > 0,
    buffer: !collides && others.some((item) => overlaps(item, spaced)),
    block: blocks.some((item) => overlaps(item, visit)),
  };
  return { collides, crosses: (["hours", "buffer", "block"] as const).filter((crossing) => found[crossing]) };
}
