import type { Box, Orientation } from "./framing";
import { CAMERA, DUSK, LAMP, SUN, WINDOW } from "./light.generated";

type Triple = readonly [number, number, number];

export interface Light {
  /** Graus, contados da direita da imagem no sentido anti-horário. */
  azimuth: number;
  elevation: number;
  /** Quanto o vidro da janela se alonga na mesa com o sol baixo. No abajur não há janela. */
  stretch?: number;
  /** Cor da luz principal e do ambiente, em luz linear. */
  sun: Triple;
  sky: Triple;
  wall: number;
  leaves: number;
  /** Inclinação da borda da sombra do texto, em graus. */
  edge: Record<Orientation, number>;
  /** Quanto da janela sobra atrás do texto, e quanto o céu sobe ali para a pedra não ficar preta. */
  veil: Record<Orientation, number>;
  lift: Record<Orientation, number>;
  /** O clarão do abajur, no lugar da janela. */
  pool?: {
    centerCm: readonly [number, number];
    innerCm: readonly [number, number];
    haloCm: readonly [number, number];
  };
}

const HALF_HOUR = 30;
/** Antes disto ainda é a noite de ontem. */
const DAWN = 5 * 60;
const radians = (degrees: number) => (degrees * Math.PI) / 180;
const FIRST = SUN[0].minutes;
/** Posição da última meia hora de sol. Cada meia hora vale 1. */
export const SUNSET = SUN.length - 1;
/** O abajur fica depois do pôr do sol, com espaço para a luz do dia sair antes de ele acender. */
export const LAMP_AT = SUNSET + 5;
/** Com o abajur já aceso, o azul da janela ainda escurece até a noite fechada. */
export const NIGHT = LAMP_AT + 1;

/** Lugar de uma hora na linha do dia, contado em meias horas desde a primeira. */
export function hourPosition(clock: number): number {
  const minutes = clock < DAWN ? clock + 24 * 60 : clock;
  const night = (minutes - LAMP.fromMinutes) / (LAMP.nightMinutes - LAMP.fromMinutes);
  if (night >= 0) return LAMP_AT + Math.min(1, night);
  return Math.min(SUNSET, Math.max(0, (minutes - FIRST) / HALF_HOUR));
}

export interface Daylight {
  light: Light;
  /** Força da luz principal: cai a zero entre o sol e o abajur. */
  power: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const mixTriple = (a: Triple, b: Triple, t: number): Triple => [
  mix(a[0], b[0], t),
  mix(a[1], b[1], t),
  mix(a[2], b[2], t),
];
const mixBoth = (a: Record<Orientation, number>, b: Record<Orientation, number>, t: number) => ({
  landscape: mix(a.landscape, b.landscape, t),
  portrait: mix(a.portrait, b.portrait, t),
});

/** O que existe com sol ou com abajur: o céu e a sombra onde o texto mora. */
const mixShade = (a: Light, b: Light, t: number) => ({
  sky: mixTriple(a.sky, b.sky, t),
  edge: mixBoth(a.edge, b.edge, t),
  veil: mixBoth(a.veil, b.veil, t),
  lift: mixBoth(a.lift, b.lift, t),
});

/** Passa pelos valores do arquivo na meia hora cheia, e entre elas muda sem quina: quina em velocidade é tranco. */
function curve(values: readonly number[], position: number): number {
  const index = Math.min(SUNSET - 1, Math.floor(position));
  const t = position - index;
  const at = (offset: number) => values[Math.min(SUNSET, Math.max(0, index + offset))] ?? 0;
  const [a, b, c, d] = [at(-1), at(0), at(1), at(2)];
  return b + (t / 2) * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
}

const ELEVATIONS = SUN.map(({ elevation }) => elevation);
const STRETCHES = ELEVATIONS.map((degrees) => Math.min(Math.max(1 / Math.tan(radians(degrees)), 0.95), 1.5));

function sunAt(position: number): Light {
  const index = Math.min(SUNSET - 1, Math.floor(position));
  const a: Light = SUN[index] ?? SUN[0];
  const b: Light = SUN[index + 1] ?? SUN[0];
  const t = position - index;
  return {
    ...mixShade(a, b, t),
    azimuth: mix(a.azimuth, b.azimuth, t),
    elevation: curve(ELEVATIONS, position),
    stretch: curve(STRETCHES, position),
    sun: mixTriple(a.sun, b.sun, t),
    wall: mix(a.wall, b.wall, t),
    leaves: mix(a.leaves, b.leaves, t),
  };
}

/** O abajur aceso com um resto de céu na janela: 0 é o anoitecer, 1 é a noite. */
const TWILIGHT: Light = { ...LAMP, ...DUSK };
const lampAt = (t: number): Light => ({
  ...LAMP,
  ...mixShade(TWILIGHT, LAMP, t),
  sun: mixTriple(TWILIGHT.sun, LAMP.sun, t),
});

/** A luz em qualquer ponto do dia. No escurecer, o sol sai por inteiro antes de o abajur acender. */
export function daylight(position: number): Daylight {
  if (position <= SUNSET) return { light: sunAt(Math.max(0, position)), power: 1 };
  if (position >= NIGHT) return { light: LAMP, power: 1 };
  if (position >= LAMP_AT) return { light: lampAt(position - LAMP_AT), power: 1 };
  const dusk = (position - SUNSET) / (LAMP_AT - SUNSET);
  const lastSun = sunAt(SUNSET);
  return {
    light: { ...(dusk < 0.5 ? lastSun : TWILIGHT), ...mixShade(lastSun, TWILIGHT, smooth(dusk)) },
    power: smooth(Math.abs(dusk * 2 - 1)),
  };
}

/**
 * O caminho que a luz percorre na mesa, medido no olho: as horas, mais o quanto a grade da janela encolhe ou estica. Às
 * 9h e às 15h30 ela muda depressa. Andando neste caminho em velocidade constante, nada dispara no meio.
 */
const SLOWING = 3;
const FINE = 16;
const PATH = [0];
for (let step = 1; step <= SUNSET * FINE; step += 1) {
  const change = curve(STRETCHES, step / FINE) - curve(STRETCHES, (step - 1) / FINE);
  PATH.push((PATH[step - 1] ?? 0) + 1 / FINE + SLOWING * Math.abs(change));
}
const END = PATH.at(-1) ?? 0;

export function pathTo(position: number): number {
  if (position >= SUNSET) return END + position - SUNSET;
  const step = Math.floor(position * FINE);
  return mix(PATH[step] ?? 0, PATH[step + 1] ?? 0, position * FINE - step);
}

export function positionOn(path: number): number {
  if (path >= END) return SUNSET + path - END;
  const next = PATH.findIndex((mark) => mark > path);
  const [from = 0, to = 1] = PATH.slice(next - 1);
  return (next - 1 + (path - from) / (to - from)) / FINE;
}

/** O raio de luz no plano da mesa: de que lado vem e quanto a sombra estica por cm de altura. */
export function ray(light: Light) {
  const azimuth = radians(light.azimuth);
  return { x: Math.cos(azimuth), y: Math.sin(azimuth), spread: 1 / Math.tan(radians(light.elevation)) };
}

/** Ponto do quadro, de 0 a 1 com y para baixo, em cm sobre a mesa. */
function onTable(orientation: Orientation, across: number, down: number): readonly [number, number] {
  const { width, height, spanCm, centerCm } = CAMERA.frames[orientation];
  return [centerCm[0] + (across - 0.5) * spanCm, centerCm[1] - ((down - 0.5) * spanCm * height) / width];
}

/** Borda inclinada da sombra do texto: normal na direção da luz e distância que livra os quatro cantos do texto. */
export function wallEdge(light: Light, orientation: Orientation, box: Box) {
  const tilt = radians(light.edge[orientation]);
  const [x, y] = orientation === "landscape" ? [Math.cos(tilt), -Math.sin(tilt)] : [-Math.sin(tilt), Math.cos(tilt)];
  const reach = [box.left, box.right].flatMap((across) =>
    [box.top, box.bottom].map((down) => {
      const [cornerX, cornerY] = onTable(orientation, across, down);
      return cornerX * x + cornerY * y;
    }),
  );
  return { x, y, offset: Math.max(...reach) + WINDOW.textMarginCm };
}

/** O lado reto do texto que olha para os objetos: normal e distância. O teto de brilho acaba ali. */
export function textSide(orientation: Orientation, box: Box): readonly [number, number, number] {
  return orientation === "landscape"
    ? [1, 0, onTable(orientation, box.right, 0)[0]]
    : [0, 1, onTable(orientation, 0, box.top)[1]];
}
