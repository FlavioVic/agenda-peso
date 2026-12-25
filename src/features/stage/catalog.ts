import type { Orientation } from "./framing";
import { hourPosition, LAMP_AT, SUNSET } from "./light";
import { SUN } from "./light.generated";
import { MANIFEST } from "./manifest.generated";
import type { CellId, SceneId, StageState } from "./types";

export type KeyHour = number | "lamp";
export type Rect = readonly [number, number, number, number];

export interface SceneInfo {
  /** As horas prontas. A primeira é a do pôster. */
  keys: readonly KeyHour[];
  /** Centro e tamanho de cada objeto que uma resposta põe na mesa, com a sombra dele inteira, em cm. */
  cells?: Record<Orientation, Partial<Record<CellId, Rect>>>;
  /** O pé do peso: x, y, raio e altura, em cm. A sombra gira em volta dele. */
  gnomon?: Record<Orientation, Rect>;
  /** Abertura da janela nesta cena. */
  opening?: number;
  glow?: boolean;
}

const scenes: Partial<Record<string, SceneInfo>> = MANIFEST;

export const sceneInfo = (id: SceneId): SceneInfo | undefined => scenes[id];

/** A pedra e a luz, sem objeto. É o que se vê no lugar de uma cena que não existe, demora ou falhou. */
export const inEmpty = (state: StageState): StageState => ({ ...state, scene: "empty" });

/** Cena que ainda não foi publicada mostra a pedra vazia: a mesa de outra pergunta diria a coisa errada. */
export const orEmpty = (state: StageState): StageState =>
  scenes[state.scene] || !scenes.empty ? state : inEmpty(state);

/** A cena que tem o dia inteiro anda de uma hora para outra. As outras têm só as horas em que aparecem. */
export const hasWholeDay = (info: SceneInfo) => info.keys.length > SUNSET;

export const posterKey = (info: SceneInfo): KeyHour => info.keys[0] ?? "lamp";

/** Lugar de um quadro na linha do dia, e o caminho de volta. */
export const keyPosition = (key: KeyHour) => (key === "lamp" ? LAMP_AT : hourPosition(key));
export const keyAt = (position: number): KeyHour =>
  position > SUNSET ? "lamp" : (SUN[Math.round(position)]?.minutes ?? "lamp");

/** O quadro da cena mais perto da hora pedida. */
export function nearestKey(info: SceneInfo, minutes: number): KeyHour {
  const wanted = hourPosition(minutes);
  const [first = "lamp", ...rest] = info.keys;
  const distance = (key: KeyHour) => Math.abs(keyPosition(key) - wanted);
  return rest.reduce((best, key) => (distance(key) < distance(best) ? key : best), first);
}

export type Layer = "amb" | "height" | "sheet" | "glow" | { key: KeyHour } | { poster: KeyHour };

const FILES = { amb: "amb.avif", height: "height.png", sheet: "low.avif", glow: "glow.avif" };

export function layerPath(scene: SceneId, orientation: Orientation, layer: Layer, variant: "base" | "full" = "base") {
  const file =
    typeof layer === "string" ? FILES[layer] : "key" in layer ? `key-${layer.key}.avif` : poster(scene, layer);
  return `scenes/${scene}/${orientation}/${variant === "full" ? "full-" : ""}${file}${VERSION}`;
}

/**
 * Muda quando alguma cena muda: o navegador guarda para sempre, e nunca junta o céu de uma versão com o sol de outra.
 * Quem define é o `next.config.ts`. Na demonstração não há `process`, e vale o cache de quem hospeda.
 */
const VERSION = typeof process !== "undefined" && process.env.SCENES_VERSION ? `?v=${process.env.SCENES_VERSION}` : "";

/** Os três arquivos de uma mesa, na hora pedida ou, para o sol sair do amanhecer, na primeira. */
export function layersOf({ scene, minutes }: StageState, orientation: Orientation, fromDawn = false): string[] {
  const info = sceneInfo(scene);
  if (!info) return [];
  const key = fromDawn && hasWholeDay(info) ? posterKey(info) : nearestKey(info, minutes);
  return (["amb", "height", { key }] as const).map((layer) => layerPath(scene, orientation, layer));
}

/** O pôster da primeira hora não leva a hora no nome. */
const poster = (scene: SceneId, { poster: key }: { poster: KeyHour }) =>
  key === scenes[scene]?.keys[0] ? "poster.webp" : `poster-${key}.webp`;
