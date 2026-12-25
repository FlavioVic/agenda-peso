import type { Day } from "@/application/contracts";
import type { Cell } from "./week-shape";

/** O nome de cada peça da semana: o que o painel usa para devolver o foco e o que diz qual está aberta. */
export const visitKey = (id: string) => `visit ${id}`;
export const blockKey = (id: string, day: Day) => `block ${id} ${day}`;

export function keyOf(day: Day, cell: Cell) {
  if (cell.type === "visit") return visitKey(cell.appointment.id);
  if (cell.type === "block") return blockKey(cell.block.id, day);
  return `${cell.type} ${day} ${cell.start}`;
}

const STEPS: Record<string, [across: number, down: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** A peça vizinha na direção da seta. De lado, a que está na mesma altura; vai pela posição, e não pela ordem. */
export function nextCell(grid: HTMLElement, from: EventTarget, key: string): HTMLElement | null {
  const step = STEPS[key];
  if (!step || !(from instanceof HTMLElement) || !from.dataset.cell) return null;
  const [across, down] = step;
  const here = from.getBoundingClientRect();
  const away = (box: DOMRect) => {
    const [x, y] = [box.left + box.width / 2 - here.left - here.width / 2, box.top - here.top];
    if (across) return x * across > here.width / 2 ? Math.abs(x) * 1000 + distance(box, here.top) : Infinity;
    // Bloqueio e consulta podem começar juntos: a ordem do desenho desempata.
    return Math.abs(x) < here.width / 2 && y * down > 0.5 ? Math.abs(y) : Infinity;
  };
  const [near] = [...grid.querySelectorAll<HTMLElement>("[data-cell]")]
    .filter((cell) => cell !== from)
    .map((cell) => ({ cell, away: away(cell.getBoundingClientRect()) }))
    .sort((a, b) => a.away - b.away);
  return near && near.away < Infinity ? near.cell : null;
}

/** Quanto falta para a peça chegar nesta altura. Zero quando ela a atravessa. */
const distance = ({ top, bottom }: DOMRect, height: number) =>
  height < top ? top - height : height >= bottom ? height - bottom + 1 : 0;

/** Fechou o painel: o foco volta para a peça de onde ele saiu, na versão da semana que está à vista. */
export function focusCell(key: string | null): boolean {
  const cells = [...document.querySelectorAll<HTMLElement>("[data-cell]")];
  const cell = cells.find((option) => option.dataset.cell === key && option.checkVisibility());
  cell?.focus({ preventScroll: true });
  return cell !== undefined;
}
