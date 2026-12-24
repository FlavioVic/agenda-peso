/** Os mesmos valores de tokens.css, para a cena, o PDF e o movimento. `tests/unit/design` compara os dois. */

export const SHADE = {
  ground: "#13171b",
  groundNear: "#1c2126",
  groundLit: "#908780",
  ink: "#f2ece2",
  inkSoft: "#c4bdb1",
  inkQuiet: "#a29c92",
  mark: "#d9a441",
  markText: "#d9a441",
  onMark: "#14181c",
  alert: "#f2977e",
  focus: "#f2ece2",
} as const;

export const PAPER: Record<Exclude<keyof typeof SHADE, "groundLit">, string> = {
  ground: "#ffffff",
  groundNear: "#f3f2ef",
  ink: "#14181c",
  inkSoft: "#4c4a46",
  inkQuiet: "#6a665f",
  mark: "#b27d1e",
  markText: "#8c6114",
  onMark: "#14181c",
  alert: "#a6301c",
  focus: "#14181c",
};

/** O ponto mais claro que a pedra na sombra pode ter embaixo de um texto. Acima disso o contraste não fecha. */
export const SHADE_CEILING = "#262b31";

export const WEIGHT = { question: 300, questionSmall: 350, rest: 400, chosen: 700 } as const;

/** Milissegundos. */
export const TIME = {
  press: 120,
  choose: 180,
  textOut: 120,
  textIn: 240,
  step: 40,
  lightOut: 260,
  swapAt: 180,
  swap: 240,
  lightInAt: 340,
  lightIn: 480,
  hour: 700,
  settle: 900,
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

/** Ponteiro de balança chegando ao lugar: passa 9,5% e assenta. `t` e o resultado vão de 0 a 1. */
export function settle(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const damping = 0.6;
  const speed = 13.5;
  const swing = speed * Math.sqrt(1 - damping * damping);
  const fade = Math.exp(-damping * speed * t);
  return 1 - fade * (Math.cos(swing * t) + ((damping * speed) / swing) * Math.sin(swing * t));
}
