import { inEmpty, layerPath, nearestKey, sceneInfo, type KeyHour, type SceneInfo } from "./catalog";
import type { ChangeKind } from "./change";
import type { Orientation } from "./framing";
import { LAMP } from "./light.generated";
import { smooth, Tween } from "./motion";
import type { Shelf } from "./shelf";
import type { SceneSlot, Slot } from "./shot";
import type { SceneId, StageState } from "./types";

/** Uma cena com lugar marcado na memória de vídeo. */
export interface Placed {
  scene: SceneId;
  info: SceneInfo;
  key: KeyHour;
  slot: SceneSlot;
  keySlot: SceneSlot;
  mood: Tween;
  flame: Tween;
  /** Quando a vela acendeu. */
  litAt: number;
}

/** A vela treme e depois queima parada. */
const FLICKER = 4000;
const CALM_LIGHT = 0.5;

/** "Durmo bem" baixa a luz da cabeceira; "mal" deixa acesa. */
export const moodLevel = (state: StageState) => (state.mood === "calm" ? CALM_LIGHT : 1);

export function placeFor(
  state: StageState,
  { key, slot, keySlot }: { key?: KeyHour | null; slot: SceneSlot; keySlot: SceneSlot },
): Placed | null {
  const info = sceneInfo(state.scene);
  if (!info) return null;
  return {
    scene: state.scene,
    info,
    key: key ?? nearestKey(info, state.minutes),
    slot,
    keySlot,
    mood: new Tween(moodLevel(state)),
    flame: new Tween(0),
    litAt: -FLICKER,
  };
}

/** Pede as três camadas da cena, ou da versão dela com os objetos das respostas. Verdadeiro quando todas estão prontas. */
export function load(
  shelf: Pick<Shelf, "put" | "has">,
  orientation: Orientation,
  { scene, key, slot, keySlot }: Pick<Placed, "scene" | "key" | "slot" | "keySlot">,
  variant: "base" | "full" = "base",
): boolean {
  const files: (readonly [Slot, string])[] = [
    [`amb${slot}`, layerPath(scene, orientation, "amb", variant)],
    [`key${keySlot}`, layerPath(scene, orientation, { key }, variant)],
    [`height${slot}`, layerPath(scene, orientation, "height", variant)],
  ];
  for (const [place, path] of files) shelf.put(place, path);
  return files.every(([place, path]) => shelf.has(place, path));
}

/** Algum arquivo desta mesa falhou, e a tentativa seguinte ainda não deu certo. */
export const lacks = (shelf: Pick<Shelf, "failed">, orientation: Orientation, { scene, key }: Placed) =>
  (["amb", "height", { key }] as const).some((layer) => shelf.failed(layerPath(scene, orientation, layer)));

/** A pedra vazia, para ocupar o lugar desta cena. */
export function emptyFor(
  { scene, key: hour }: Placed,
  { slot, keySlot }: { slot: SceneSlot; keySlot: SceneSlot },
): Placed | null {
  if (scene === "empty") return null;
  return placeFor(inEmpty({ scene, minutes: hour === "lamp" ? LAMP.fromMinutes : hour }), { slot, keySlot });
}

/** Deixa a pedra vazia por perto, ainda comprimida, para o caso de a rede cair no meio das perguntas. */
export function keepEmptyNear(shelf: Pick<Shelf, "fetch">, orientation: Orientation): void {
  const key = sceneInfo("empty")?.keys[0];
  if (!key) return;
  for (const layer of ["amb", "height", { key }] as const)
    shelf.fetch(layerPath("empty", orientation, layer)).catch(() => undefined);
}

/** Como uma mesa dá lugar a outra. */
export function kindOf(from: Placed, to: Placed, direction: StageState["direction"]): ChangeKind {
  // Os objetos de quem demorou entram na pedra que já está na tela: não há mesa para trocar.
  if (from.scene === to.scene || from.scene === "empty") return "repeat";
  if (direction === "back") return "back";
  const lampOn = to.key === "lamp" && from.key !== "lamp";
  return lampOn || to.scene === "consent" || to.scene === "done" ? "turn" : "step";
}

export const flickering = (place: Placed, now: number) => now < place.litAt + FLICKER;

export function flameAt(place: Placed, now: number): number {
  const elapsed = now - place.litAt;
  const flame = place.flame.at(now);
  if (elapsed >= FLICKER) return flame;
  const t = elapsed / 1000;
  const tremble = Math.sin(t * 21) * 0.5 + Math.sin(t * 34.7 + 1) * 0.3 + Math.sin(t * 9.1 + 2) * 0.5;
  return flame * (1 + 0.07 * tremble * (1 - smooth(elapsed / FLICKER)));
}
