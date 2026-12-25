import type { MeasureSeries } from "@/application/contracts";
import { foldText } from "@/domain/patient/name";
import { daysBetween } from "@/domain/scheduling/time";

export type MeasurePoint = MeasureSeries["points"][number];

/** Com um ou dois pontos, uma linha diria mais do que se sabe. */
const FEWEST_POINTS = 3;
const STEPS = [1, 2, 5, 10, 20, 50, 100] as const;
const MOST_GAPS = 5;

/** Altura só vai na tabela: quase não muda, e um desenho dela só mostraria erro de medição. */
export const hasChart = ({ id, points }: Pick<MeasureSeries, "id" | "points">) =>
  id !== "height" && points.length >= FEWEST_POINTS && points[0]?.day !== points.at(-1)?.day;

/**
 * O eixo. Começar do zero esconderia tudo, e colar nos valores faria 300 g parecerem um precipício. A janela tem pelo
 * menos 10% do valor, e nunca menos de 4 unidades: o que é pouco aparece pouco.
 */
export function axisOf(values: readonly number[]) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const middle = (low + high) / 2;
  const reach = Math.max(high - low, middle * 0.1, 4) / 2;
  const ends = (step: number) =>
    [Math.max(0, Math.floor((middle - reach) / step)), Math.ceil((middle + reach) / step)] as const;
  const step = STEPS.find((size) => ends(size)[1] - ends(size)[0] <= MOST_GAPS) ?? 200;
  const [first, last] = ends(step);
  const ticks = Array.from({ length: last - first + 1 }, (_, index) => (first + index) * step);
  return { min: first * step, max: last * step, ticks };
}

export interface Spot extends MeasurePoint {
  /** De 0 a 100, da esquerda para a direita, na proporção dos dias, e não das consultas. */
  x: number;
  /** De 0 a 100, de cima para baixo. */
  y: number;
}

export interface MethodChange {
  x: number;
  method: string;
}

export interface Drawing {
  ticks: { value: number; y: number }[];
  spots: Spot[];
  /** A linha para onde muda o jeito de medir: bioimpedância e dobras não se comparam. */
  strokes: Spot[][];
  changes: MethodChange[];
}

export function draw(points: readonly MeasurePoint[]): Drawing {
  const { min, max, ticks } = axisOf(points.map(({ value }) => value));
  const [start, end] = [points[0]!.day, points.at(-1)!.day];
  const length = Math.max(1, daysBetween(start, end));
  const heightOf = (value: number) => ((max - value) / (max - min)) * 100;
  const spots = points.map((point) => ({
    ...point,
    x: (daysBetween(start, point.day) / length) * 100,
    y: heightOf(point.value),
  }));

  const strokes: Spot[][] = [];
  const changes: MethodChange[] = [];
  let current: string | null = null;
  for (const spot of spots) {
    // Quem não anotou o método não disse que ele mudou.
    const isChange = spot.method !== null && current !== null && foldText(spot.method) !== foldText(current);
    if (isChange) changes.push({ x: spot.x, method: spot.method! });
    if (strokes.length === 0 || isChange) strokes.push([]);
    strokes.at(-1)!.push(spot);
    current = spot.method ?? current;
  }
  return { ticks: ticks.map((value) => ({ value, y: heightOf(value) })), spots, strokes, changes };
}

/** O ponto mais perto do dedo, só pelo dia. No mesmo dia, o anotado por último. */
export const nearest = (spots: readonly Spot[], x: number) =>
  spots.reduce((best, spot) => (Math.abs(spot.x - x) <= Math.abs(best.x - x) ? spot : best));

/** Largura do número e altura dele, em porcentagem do desenho num celular, onde ele é mais apertado. */
const LABEL = { width: 27, height: 15 } as const;

/**
 * Onde o número do ponto cabe sem cobrir a linha: logo acima ou logo abaixo de tudo o que ela faz naquele trecho, no
 * lado mais perto do ponto. Em cima do desenho há sempre lugar guardado; embaixo estão as datas.
 */
export function labelPlace(strokes: readonly (readonly Spot[])[], { x, y }: Spot): { y: number; isUnder: boolean } {
  const left = x - (LABEL.width * x) / 100;
  const right = left + LABEL.width;
  const heights = [y];
  for (const stroke of strokes) {
    stroke.forEach((spot, index) => {
      if (spot.x >= left && spot.x <= right) heights.push(spot.y);
      const next = stroke[index + 1];
      if (!next || next.x === spot.x) return;
      for (const edge of [left, right]) {
        if (edge > spot.x && edge < next.x) {
          heights.push(spot.y + ((next.y - spot.y) * (edge - spot.x)) / (next.x - spot.x));
        }
      }
    });
  }
  const [top, bottom] = [Math.min(...heights), Math.max(...heights)];
  const isUnder = bottom <= 100 - LABEL.height && bottom - y < y - top;
  return { y: isUnder ? bottom : top, isUnder };
}
