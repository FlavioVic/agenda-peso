import { textBox, type Crop, type Orientation } from "./framing";
import { ray, textSide, wallEdge } from "./light";
import { CAMERA, WINDOW } from "./light.generated";
import type { Uniforms } from "./program";
import { MAX_CELLS } from "./shader";
import type { Blade, SceneSlot, Shot, Side, WalkStep } from "./shot";

/** A folha de horas: seis colunas e quatro linhas, na ordem do dia, o abajur por último. */
export const SHEET = [6, 4] as const;
const SMALL_SIDE = 480;

/** Na paisagem não há verga: a sombra dela fica longe, acima de qualquer coisa. */
const NO_LINTEL = 1000;
/** Inclinada como a borda da parede: é a mesma família de sombra. Em pé, menos: a tela alta faria ela demorar a entrar. */
const BLADE_TILT = { landscape: -0.24, portrait: -0.13 };
/** Meia largura, em partes da mesa à vista: a lâmina do passo e a sombra da virada. */
const BLADE_WIDTH = 0.15;
const TURN_WIDTH = 0.45;

export const other = (slot: SceneSlot): SceneSlot => (slot === 0 ? 1 : 0);

/** Pontos do quadro inteiro e de uma célula da folha de horas. */
export function frameSize(orientation: Orientation) {
  const { width, height } = CAMERA.frames[orientation];
  const ratio = SMALL_SIDE / Math.max(width, height);
  return { width, height, smallWidth: Math.round(width * ratio), smallHeight: Math.round(height * ratio) };
}

/** Centro e tamanho do quadro inteiro, em cm. */
export function frameOnTable(orientation: Orientation) {
  const { width, height, spanCm, centerCm } = CAMERA.frames[orientation];
  return [centerCm[0], centerCm[1], spanCm, (spanCm * height) / width] as const;
}

/** Quando outra cena chega, ela fica com a segunda textura: a meia hora que tem quadro grande vai na primeira. */
const stepsOf = ({ walk, arriving }: Shot): Shot["walk"] =>
  walk && arriving && walk[1].key !== null ? [walk[1], walk[0]] : walk;

/** Que quadro grande o desenho lê como primeiro e como segundo. */
export function keySlots(shot: Shot): readonly [SceneSlot, SceneSlot] {
  const { table, arriving } = shot;
  const walk = stepsOf(shot);
  if (!walk) return [table.key, arriving?.key ?? other(table.key)];
  const first = walk[0].key ?? other(arriving?.key ?? walk[1].key ?? 1);
  return [first, arriving?.key ?? walk[1].key ?? other(first)];
}

/** Leva a lâmina de fora a fora da parte da mesa que aparece, com a sobra macia já do lado de fora nas duas pontas. */
function sweep({ progress, forward, wide }: Blade, orientation: Orientation, crop: Crop) {
  const [centerX, centerY, spanX, spanY] = frameOnTable(orientation);
  const way = forward ? 1 : -1;
  const tilt = BLADE_TILT[orientation];
  const [x, y] = [Math.cos(tilt) * way, Math.sin(tilt) * way];
  const [width, height] = [crop.width * spanX, crop.height * spanY];
  const middleX = centerX + (crop.x + crop.width / 2 - 0.5) * spanX;
  const middleY = centerY - (crop.y + crop.height / 2 - 0.5) * spanY;
  const middle = middleX * x + middleY * y;
  const reach = (Math.abs(x) * width + Math.abs(y) * height) / 2;
  const half = (wide ? TURN_WIDTH : BLADE_WIDTH) * width;
  const [from, to] = [middle - reach - half, middle + reach + 1.9 * half];
  return [x, y, from + (to - from) * progress, half];
}

function walking(shot: Shot, steps: readonly WalkStep[]): Uniforms {
  const { smallWidth, smallHeight } = frameSize(shot.orientation);
  const [columns, rows] = SHEET;
  return {
    uGnomon: shot.gnomon ?? [0, 0, 0, 0],
    uSheet: [1 / columns, 1 / rows, 0.5 / (smallWidth * columns), 0.5 / (smallHeight * rows)],
    uStep: steps.flatMap(({ weight, sharp, key, cell }) => [
      weight,
      key === null ? 0 : sharp,
      (cell % columns) / columns,
      Math.floor(cell / columns) / rows,
    ]),
    uStepRay: steps.flatMap(({ light }) => {
      const { x, y, spread } = ray(light);
      return [x, y, spread, 0];
    }),
  };
}

/** Quanto desfazer do estiramento das folhas ao longo do raio, em cada lado. */
export const leafPull = (shot: Shot) =>
  [shot.table, shot.arriving ?? shot.table].map(({ light }) => {
    const stretch = Math.min(1 / Math.sin((light.elevation * Math.PI) / 180), 1.9) - 1;
    return 1 / (1 + 0.55 * stretch) - 1;
  });

/** Um `Shot` nos números que o shader lê. O sentido de cada um está em `shader.ts`. */
export function uniformsOf(shot: Shot, crop: Crop, rows: number): Uniforms {
  const { orientation, table, arriving, blade, cells } = shot;
  const sides = [table, arriving ?? table] as const;
  const box = textBox(orientation, crop);
  const frame = frameOnTable(orientation);
  const rays = sides.map((side) => ray(side.light));
  const both = <T>(read: (side: Side, index: number) => readonly T[]) => sides.flatMap(read);
  const { smallWidth, smallHeight, width, height } = frameSize(orientation);
  const steps = stepsOf(shot);
  return {
    uView: frame,
    uCrop: [crop.x, crop.y, crop.width, crop.height],
    uRows: rows,
    uSky: both(({ light, air }) => light.sky.map((value) => value * air)),
    uSun: both(({ light, power }) => light.sun.map((value) => value * power)),
    uGlow: sides.map((side) => side.glow),
    uExtraSize: [width / (smallWidth * SHEET[0]), height / (smallHeight * SHEET[1])],
    uShown: arriving ? shot.shown : 0,
    uBlade: blade ? sweep(blade, orientation, crop) : [0, 0, 0, 0],
    uRay: rays.flatMap(({ x, y, spread }, index) => {
      const closed = 1 - (sides[index]?.opening ?? 1);
      return [x, y, spread, (WINDOW.pierCm + (WINDOW.paneAcrossCm - WINDOW.pierCm) * closed) / 2];
    }),
    uEdge: both(({ light, retreat }) => {
      const { x, y, offset } = wallEdge(light, orientation, box);
      return [x, y, offset, retreat];
    }),
    uText: textSide(orientation, box),
    uPane: both(({ light: { wall, stretch = 1, leaves } }) => {
      const facing = (wall * Math.PI) / 180;
      return [Math.cos(facing), Math.sin(facing), WINDOW.paneAlongCm * stretch, leaves];
    }),
    uPool: both(({ light: { pool } }) => (pool ? [...pool.centerCm, ...pool.innerCm] : [0, 0, 0, 0])),
    uHalo: sides.map(({ light }) => light.pool?.haloCm).find(Boolean) ?? [0, 1],
    uVeil: sides.map(({ light }) => light.veil[orientation]),
    uLift: sides.map(({ light }) => light.lift[orientation]),
    uFade: WINDOW.fadeCm[orientation],
    uAnchor: WINDOW.anchorCm[orientation],
    uLintel: orientation === "portrait" ? frame[1] + (0.5 - CAMERA.lintel) * frame[3] : NO_LINTEL,
    uCells: arriving ? 0 : cells.length,
    uCellRect: Array.from({ length: MAX_CELLS }, (_, index) => cells[index]?.rect ?? [0, 0, 0, 0]).flat(),
    uCellOn: Array.from({ length: MAX_CELLS }, (_, index) => cells[index]?.on ?? 0),
    uWalking: steps ? 1 : 0,
    ...(steps ? walking(shot, steps) : {}),
  };
}
