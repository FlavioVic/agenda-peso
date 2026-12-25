import { CAMERA } from "./light.generated";

export type Orientation = "landscape" | "portrait";
/** Sem cena: zoom alto, tela baixa e estreita ou contraste forçado. Só a cor da sombra. */
export type Framing = Orientation | "none";

/** As mesmas condições de `stage.css` e do `<picture>` do pôster. `em` acompanha o zoom. */
export const FRAMING_QUERY: Record<Orientation, string> = {
  landscape: "(min-width: 44em) and (min-aspect-ratio: 1/1)",
  portrait: "(min-height: 30em) and (max-aspect-ratio: 9999/10000)",
};

export const matches = (query: string) => matchMedia(query).matches;

export const framingNow = (): Framing =>
  (!matches("(forced-colors: active)") &&
    (["landscape", "portrait"] as const).find((name) => matches(FRAMING_QUERY[name]))) ||
  "none";

/** Parte do quadro que a tela mostra, de 0 a 1, com y para baixo. */
export interface Crop {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Onde o corte se prende: na paisagem ele sai do lado do texto, no retrato sai de baixo. */
const ANCHOR = { landscape: [0.7, 0.5], portrait: [0.5, 0] } as const;

/** `down` troca a altura em que o corte se prende, de 0, em cima, a 1. */
export function crop(orientation: Orientation, width: number, height: number, down?: number): Crop {
  const frame = CAMERA.frames[orientation];
  const ratio = width / height / (frame.width / frame.height);
  const [anchorX, anchorY] = ANCHOR[orientation];
  const visible = { width: Math.min(1, ratio), height: Math.min(1, 1 / ratio) };
  return { x: (1 - visible.width) * anchorX, y: (1 - visible.height) * (down ?? anchorY), ...visible };
}

const MAX_DENSITY = 2;

/** Pontos do canvas por ponto da página. Nunca mais do que a imagem tem para dar. */
export function density(orientation: Orientation, width: number, height: number, screen: number): number {
  const shown = CAMERA.frames[orientation].width * crop(orientation, width, height).width;
  return Math.min(screen, MAX_DENSITY, shown / width);
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * A área do texto, em frações do quadro. É a do pôster, a não ser que o corte empurre a coluna para dentro da luz:
 * aí a borda da sombra anda junto com ela.
 */
export function textBox(orientation: Orientation, visible: Crop): Box {
  const box: Box = CAMERA.text[orientation];
  if (orientation === "portrait") return box;
  return { ...box, right: Math.max(box.right, visible.x + CAMERA.text.landscape.right * visible.width) };
}
