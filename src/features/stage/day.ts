import { keyAt, type KeyHour } from "./catalog";
import { daylight, LAMP_AT, pathTo, positionOn, SUNSET } from "./light";
import { LAMP } from "./light.generated";
import { Tween, Walk } from "./motion";
import type { SceneSlot, WalkStep } from "./shot";

const LAMP_CELL = SUNSET + 1;
/** O quadro grande entra por cima do pequeno enquanto a luz pousa: a sombra ganha foco ao parar. */
const SHARPEN = 140;

const cellAt = (position: number) => (position >= LAMP_AT ? LAMP_CELL : Math.round(position));

interface Picture {
  cell: number | null;
  loaded: boolean;
  sharp: Tween;
}

interface Loader {
  put: (slot: SceneSlot, key: KeyHour) => void;
  has: (slot: SceneSlot, key: KeyHour) => boolean;
}

/** O sol andando sobre uma cena que tem o dia inteiro: posição, folha de horas e os dois quadros grandes. */
export class Day {
  /** Onde a luz está no caminho dela, que não é em horas: ver `pathTo`. */
  private readonly walk = new Walk(0);
  private goal = 0;
  private readonly pictures: [Picture, Picture] = [this.empty(), this.empty()];

  /** A cena acabou de entrar, com o quadro grande da hora dela já na memória. */
  land(position: number, slot: SceneSlot): void {
    this.goal = position;
    this.walk.jump(pathTo(position));
    this.pictures[slot] = { cell: cellAt(position), loaded: true, sharp: new Tween(1) };
    this.release(slot === 0 ? 1 : 0);
  }

  get target(): number {
    return this.goal;
  }

  position(now: number): number {
    return this.walk.done(now) ? this.goal : positionOn(this.walk.at(now));
  }

  aim(position: number, now: number, duration?: number): void {
    this.goal = position;
    this.walk.to(pathTo(position), now, duration);
  }

  /** O lugar passa a ser de outra imagem. */
  release(slot: SceneSlot): void {
    this.pictures[slot] = this.empty();
  }

  /** O quadro grande que mais aparece agora; o outro lugar pode ser usado pela próxima cena. */
  keep(now: number): SceneSlot {
    const weights = this.weights(now);
    const shown = (slot: SceneSlot) => {
      const { cell, sharp } = this.pictures[slot];
      return cell === null ? -1 : (weights.get(cell) ?? 0) * sharp.at(now);
    };
    return shown(1) > shown(0) ? 1 : 0;
  }

  update(now: number, load: Loader): void {
    const wanted = cellAt(this.goal);
    if (!this.pictures.some(({ cell }) => cell === wanted)) {
      const weights = this.weights(now);
      const free = ([1, 0] as const).find((slot) => {
        const { cell } = this.pictures[slot];
        return cell === null || !weights.has(cell);
      });
      // Com os dois quadros à vista, a troca espera: em instantes a luz sai de cima de um deles.
      if (free !== undefined) {
        this.pictures[free] = { cell: wanted, loaded: false, sharp: new Tween(0) };
        load.put(free, keyAt(wanted));
      }
    }
    for (const slot of [0, 1] as const) {
      const picture = this.pictures[slot];
      if (picture.cell === null || picture.loaded || !load.has(slot, keyAt(picture.cell))) continue;
      picture.loaded = true;
      picture.sharp.to(1, now, SHARPEN);
    }
  }

  /** O quadro grande da hora exata, quando a luz já parou e ele já está inteiro. Aí não há o que fundir. */
  resting(now: number): SceneSlot | null {
    if (!this.walk.done(now)) return null;
    const slot = this.pictures.findIndex(
      ({ cell, loaded, sharp }) => cell === cellAt(this.goal) && loaded && sharp.done(now),
    );
    return slot === 0 || slot === 1 ? slot : null;
  }

  moving(now: number): boolean {
    return !this.walk.done(now) || this.pictures.some(({ sharp }) => !sharp.done(now));
  }

  steps(now: number): readonly [WalkStep, WalkStep] {
    const [first, second] = [...this.weights(now)].map(([cell, weight]): WalkStep => {
      const slot = this.pictures.findIndex((picture) => picture.cell === cell && picture.loaded);
      const picture = this.pictures[slot];
      return {
        weight,
        cell,
        light: cell === LAMP_CELL ? LAMP : daylight(cell).light,
        key: slot === 0 || slot === 1 ? slot : null,
        sharp: picture?.sharp.at(now) ?? 0,
      };
    });
    const blank: WalkStep = { weight: 0, cell: 0, light: LAMP, key: null, sharp: 0 };
    return [first ?? blank, second ?? blank];
  }

  /** Quanto de cada meia hora entra na luz de agora. */
  private weights(now: number): Map<number, number> {
    const position = this.position(now);
    if (position > SUNSET) return new Map([[position < (SUNSET + LAMP_AT) / 2 ? SUNSET : LAMP_CELL, 1]]);
    const before = Math.floor(position);
    const part = position - before;
    return new Map(
      part
        ? [
            [before, 1 - part],
            [before + 1, part],
          ]
        : [[before, 1]],
    );
  }

  private empty(): Picture {
    return { cell: null, loaded: false, sharp: new Tween(0) };
  }
}
