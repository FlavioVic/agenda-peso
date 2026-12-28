import type { Minutes } from "@/application/contracts";

type Color = readonly [number, number, number];

/** O papel da agenda em cada luz, medido na cena já pintada. Do pôr do sol em diante ele para antes, para a tinta ler. */
const PAPER: readonly (readonly [Minutes, Color])[] = [
  [420, [229, 218, 199]],
  [540, [231, 224, 210]],
  [600, [231, 224, 208]],
  [660, [232, 224, 206]],
  [720, [233, 224, 205]],
  [780, [233, 224, 203]],
  [840, [232, 222, 201]],
  [900, [231, 221, 198]],
  [930, [231, 220, 196]],
  [1020, [230, 209, 171]],
  [1050, [226, 197, 156]],
  [1080, [222, 183, 146]],
  [1110, [196, 186, 184]],
  [1140, [212, 181, 146]],
];

const NOON = 750;
const LAMP = 1110;
/** Antes disto ainda é a noite de ontem, como na mesa. */
const DAWN = 300;
const NIGHT = 1140;
/** Até onde a sombra de uma folha se afasta dela, em pontos, com o sol mais baixo. */
const REACH = 9;

function paperAt(minutes: Minutes): Color {
  const after = PAPER.findIndex(([at]) => at >= minutes);
  if (after === 0) return PAPER[0]![1];
  if (after < 0) return PAPER.at(-1)![1];
  const [from, start] = PAPER[after - 1]!;
  const [to, end] = PAPER[after]!;
  const part = (minutes - from) / (to - from);
  const mix = (channel: 0 | 1 | 2) => Math.round(start[channel] + (end[channel] - start[channel]) * part);
  return [mix(0), mix(1), mix(2)];
}

/** A cor de uma folha sobre a mesa e para que lado a sombra dela cai: de manhã para a direita, à tarde para a esquerda. */
export function sheetLight(clock: Minutes): { paper: string; shade: string } {
  const minutes = clock < DAWN ? NIGHT : clock;
  const isLamp = minutes >= LAMP;
  const turn = isLamp ? -0.4 : Math.min(1, Math.max(-1, (NOON - minutes) / 330));
  return { paper: `rgb(${paperAt(minutes).join(" ")})`, shade: `${Math.round(turn * REACH)}px` };
}
