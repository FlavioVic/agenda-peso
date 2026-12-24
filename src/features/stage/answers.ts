import { TIME } from "@/design/tokens";
import type { Orientation } from "./framing";
import { smooth, Tween } from "./motion";
import type { Placed } from "./placed";
import type { CellPatch } from "./shot";
import type { CellId } from "./types";

const GAP = 90;

/** Os objetos que as respostas põem na mesa. Entram com a luz, um depois do outro. */
export class Answers {
  private readonly shown = new Map<CellId, Tween>();

  aim(place: Placed, orientation: Orientation, wanted: readonly CellId[], now: number, calm: boolean): void {
    let order = 0;
    for (const id of Object.keys(place.info.cells?.[orientation] ?? {}) as CellId[]) {
      const on = Number(wanted.includes(id));
      const cell = this.shown.get(id) ?? new Tween(0);
      this.shown.set(id, cell);
      if (cell.target === on) continue;
      cell.to(on, now, calm ? 0 : TIME.object, smooth, calm ? 0 : order * GAP);
      order += 1;
    }
  }

  patches(place: Placed, orientation: Orientation, now: number): CellPatch[] {
    const rects = place.info.cells?.[orientation] ?? {};
    return [...this.shown].flatMap(([id, cell]) => {
      const rect = rects[id];
      return rect ? [{ rect, on: cell.at(now) }] : [];
    });
  }

  done(now: number): boolean {
    return [...this.shown.values()].every((cell) => cell.done(now));
  }

  clear(): void {
    this.shown.clear();
  }
}
