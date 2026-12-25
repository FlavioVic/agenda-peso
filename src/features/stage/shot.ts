import type { Orientation } from "./framing";
import type { Light } from "./light";

/** Lugares fixos na memória de vídeo. Trocar de cena reaproveita, nunca cria. */
export type Slot = "amb0" | "amb1" | "key0" | "key1" | "height0" | "height1" | "extra";
export type SceneSlot = 0 | 1;
export const other = (slot: SceneSlot): SceneSlot => (slot === 0 ? 1 : 0);

/** Onde fixar os objetos das respostas. */
export interface BakeSlots {
  scene: SceneSlot;
  key: SceneSlot;
}

/** Uma cena na luz de agora, como um dos lados do desenho. */
export interface Side {
  slot: SceneSlot;
  key: SceneSlot;
  light: Light;
  /** Força da luz principal e do ambiente, sobre a da hora. */
  power: number;
  air: number;
  /** Quanto a parede avançou sobre a luz, em cm. */
  retreat: number;
  /** Abertura da janela: 1 inteira, perto de 0 uma fresta. */
  opening: number;
  /** Chama da vela, onde houver. */
  glow: number;
}

export interface WalkStep {
  weight: number;
  light: Light;
  /** Índice da célula na folha de horas. */
  cell: number;
  /** Quadro grande desta hora, se já chegou, e o quanto ele já substituiu o pequeno. */
  key: SceneSlot | null;
  sharp: number;
}

export interface CellPatch {
  /** Centro e tamanho, em cm. */
  rect: readonly [number, number, number, number];
  on: number;
}

/** A sombra que atravessa a mesa entre duas cenas: de 0, ainda fora, a 1, já do outro lado. */
export interface Blade {
  progress: number;
  forward: boolean;
  /** Na virada ela é larga como a metade da mesa. */
  wide: boolean;
}

/** Tudo o que um quadro precisa saber. O pintor não guarda estado nem conhece tempo. */
export interface Shot {
  orientation: Orientation;
  table: Side;
  /** A cena que está chegando. */
  arriving: Side | null;
  shown: number;
  blade: Blade | null;
  walk: readonly [WalkStep, WalkStep] | null;
  gnomon: readonly [number, number, number, number] | null;
  cells: readonly CellPatch[];
  wind: { strength: number; seconds: number };
}
