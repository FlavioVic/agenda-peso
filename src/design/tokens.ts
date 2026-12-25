/** Os mesmos valores de tokens.css, para a cena, o PDF e o movimento. `tests/unit/design` compara os dois. */

export const SHADE = {
  ground: "#17191b",
  groundNear: "#1c2126",
  groundLit: "#4a443c",
  ink: "#f2ece2",
  inkSoft: "#c4bdb1",
  inkQuiet: "#a29c92",
  hairline: "#7e786f",
  mark: "#bf9650",
  markText: "#bf9650",
  onMark: "#14181c",
  symbolDay: "#a87c33",
  alert: "#f2977e",
  focus: "#f2ece2",
} as const;

export const PAPER: Record<Exclude<keyof typeof SHADE, "groundLit">, string> = {
  ground: "#ffffff",
  groundNear: "#f3f2ef",
  ink: "#14181c",
  inkSoft: "#4c4a46",
  inkQuiet: "#6a665f",
  hairline: "#8a857c",
  mark: "#a87c33",
  markText: "#8c6114",
  onMark: "#14181c",
  symbolDay: "#bf9650",
  alert: "#a6301c",
  focus: "#14181c",
};

/** O ponto mais claro que a pedra na sombra pode ter embaixo de um texto. Acima disso o contraste não fecha. */
export const SHADE_CEILING = "#262b31";

export const WEIGHT = { question: 300, questionSmall: 350, rest: 400, chosen: 700 } as const;

/** Milissegundos. `turn` é a virada de três fases; `step`, a lâmina de sombra; `repeat`, o toque seguido, sem lâmina. */
export const TIME = {
  turn: 820,
  lightOut: 260,
  swapAt: 180,
  swap: 240,
  lightInAt: 340,
  lightIn: 480,
  step: 480,
  back: 360,
  repeat: 200,
  textOut: 120,
  textIn: 240,
  object: 240,
  press: 120,
  choose: 180,
} as const;

type Bezier = readonly [number, number, number, number];

export const EASE: { out: Bezier; light: Bezier } = {
  out: [0.23, 1, 0.32, 1],
  light: [0.65, 0, 0.2, 1],
};

/** O percurso entre duas horas dura conforme a distância, entre 500 e 1100 ms. */
export function hourTravelTime(from: number, to: number): number {
  const halfHours = Math.abs(to - from) / 30;
  return Math.round(Math.min(1100, 500 + halfHours * 30));
}

/** Com a seta segurada, a luz persegue a hora sem passar disto: 9 h de sol por segundo, em minutos. */
export const SUN_SPEED_LIMIT = 540;
