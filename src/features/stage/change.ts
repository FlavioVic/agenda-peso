import { TIME } from "@/design/tokens";
import { easeLight, easeOut, smooth } from "./motion";
import type { Blade } from "./shot";

/**
 * Troca de cena. `turn`: a luz se recolhe, uma sombra larga passa trocando a mesa e a luz entra na hora nova. `step` e
 * `back`: uma lâmina de sombra atravessa. `repeat`: uma imagem dissolve na outra, sem escurecer, para quem vai e volta
 * depressa não ver a tela piscar e para quem pediu menos movimento.
 */
export type ChangeKind = "turn" | "step" | "back" | "repeat";

export const DURATION: Record<ChangeKind, number> = {
  turn: TIME.turn,
  step: TIME.step,
  back: TIME.back,
  repeat: TIME.repeat,
};

/** Até onde a troca pode ir sem a cena nova: a luz já se recolheu e a mesa espera na sombra. */
export const DARK_AT = 220;

export interface Look {
  power: number;
  air: number;
  retreat: number;
}

export interface ChangeLook {
  shown: number;
  blade: Blade | null;
  leaving: Look;
  arriving: Look;
}

const FULL: Look = { power: 1, air: 1, retreat: 0 };
/** Quanto a borda da parede anda para cobrir a luz inteira, em cm. */
const RETREAT = 34;
/** O que sobra do ambiente enquanto a luz está fora. A mesa escurece, mas nunca some: tela preta parece defeito. */
const DIM = 0.42;

/** Nenhuma troca acontecendo. */
export const AT_REST: ChangeLook = { shown: 0, blade: null, leaving: FULL, arriving: FULL };

export function lookAt(kind: ChangeKind, elapsed: number): ChangeLook {
  const progress = Math.min(1, Math.max(0, elapsed / DURATION[kind]));
  switch (kind) {
    case "turn": {
      const out = easeLight(elapsed / TIME.lightOut);
      const back = easeOut((elapsed - TIME.lightInAt) / TIME.lightIn);
      const swept = (elapsed - DARK_AT) / TIME.swap;
      const air = 1 - (1 - DIM) * (smooth(elapsed / DARK_AT) - smooth(back / 0.8));
      return {
        shown: swept < 1 ? 0 : 1,
        blade: swept > 0 && swept < 1 ? { progress: swept, forward: true, wide: true } : null,
        leaving: { power: 1 - smooth((out - 0.3) / 0.6), air, retreat: RETREAT * out },
        arriving: { power: smooth(back / 0.6), air, retreat: RETREAT * (1 - back) },
      };
    }
    case "step":
    case "back":
      return {
        shown: 0,
        blade: { progress: 0.75 * progress + 0.25 * smooth(progress), forward: kind === "step", wide: false },
        leaving: FULL,
        arriving: FULL,
      };
    default:
      return { shown: smooth(progress), blade: null, leaving: FULL, arriving: FULL };
  }
}
