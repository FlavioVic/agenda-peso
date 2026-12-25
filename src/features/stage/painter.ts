import { foliage, hash01 } from "./foliage";
import type { Crop, Orientation } from "./framing";
import { Memory, type Size, type Texture } from "./memory";
import { Program, type Uniforms } from "./program";
import { COPY, GLASS_SIZE, LEAVES, NOISE_SIZE, PICTURE, VERTEX } from "./shader";
import { type BakeSlots, type CellPatch, other, type SceneSlot, type Shot, type Slot } from "./shot";
import { frameOnTable, frameSize, keySlots, leafPull, SHEET, uniformsOf } from "./uniforms";

/** Cada textura do desenho fica na unidade do lugar dela nesta lista. */
const SAMPLERS = "tAmb0 tAmb1 tKey0 tKey1 tHeight0 tHeight1 tExtra tSmall tLeaves tNoise tGlass".split(" ");
const SPARE_UNIT = SAMPLERS.length;

const LEAF_SIZE = 256;
const FEATHER_CM = 0.72;

/** A mesa cobre tudo e não tem profundidade: o que não se usa não ocupa memória, e a placa econômica dá conta. */
export const openContext = (canvas: HTMLCanvasElement, more: WebGLContextAttributes = {}) =>
  canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    ...more,
  });

/** Desenha um `Shot`. Não sabe de tempo, de cena nem de React. */
export class Painter {
  private readonly memory: Memory;
  private readonly picture: Program;
  private readonly leaves: Program;
  private readonly copy: Program;
  private orientation: Orientation | null = null;
  private wind = "";
  private ready = false;
  private compiled = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.picture = new Program(gl, VERTEX, PICTURE, SAMPLERS);
    this.leaves = new Program(gl, VERTEX, LEAVES);
    this.copy = new Program(gl, VERTEX, COPY, ["tFrom"], SPARE_UNIT);
    this.memory = new Memory(gl, SPARE_UNIT);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.memory.create("leaves", gl.RG8, [LEAF_SIZE, LEAF_SIZE], true);
    this.memory.create("noise", gl.RGBA8, [NOISE_SIZE, NOISE_SIZE]);
    this.memory.fill("noise", gl.RGBA, grain());
    this.memory.create("glass", gl.RG8, [GLASS_SIZE, GLASS_SIZE]);
    this.memory.fill("glass", gl.RG, glass());
  }

  get textures(): number {
    return this.memory.count;
  }

  /** O desenho já compilou? Pedir um quadro antes disso prenderia a página até ele ficar pronto. */
  isReady(): boolean {
    return (this.ready ||= [this.picture, this.leaves, this.copy].every((program) => program.isReady()));
  }

  /**
   * Reserva a memória do enquadramento. Só virar o aparelho faz isto acontecer de novo. Devolve se refez. `isBand`: a
   * faixa do painel nunca troca de mesa, e o que é da segunda mesa fica com um ponto só: 23 MB a menos.
   */
  allocate(orientation: Orientation, isBand = false): boolean {
    if (this.orientation === orientation) return false;
    this.orientation = orientation;
    const { RGBA8 } = this.gl;
    const { width, height, smallWidth, smallHeight } = frameSize(orientation);
    const swapped = (across: number, down: number): Size => (isBand ? [1, 1] : [across, down]);
    this.memory.create("amb0", RGBA8, [width, height], true);
    this.memory.create("amb1", RGBA8, swapped(width, height), true);
    for (const slot of [0, 1] as const) this.memory.create(`key${slot}`, RGBA8, [width, height], true);
    this.memory.create("height0", RGBA8, [smallWidth, smallHeight], true);
    this.memory.create("height1", RGBA8, swapped(smallWidth, smallHeight), true);
    this.memory.create("extra", RGBA8, swapped(smallWidth * SHEET[0], smallHeight * SHEET[1]));
    this.memory.create("small", RGBA8, swapped(smallWidth, smallHeight), true);
    return true;
  }

  upload(slot: Slot, image: ImageBitmap, row: number, rows: number): void {
    this.memory.upload(slot, image, row, rows);
  }

  /** A mesa na sombra em tamanho pequeno: é por ela que a folha de horas é dividida. */
  shrink(slot: SceneSlot): void {
    this.compile();
    const [width, height] = this.memory.sizeOf(`amb${slot}`);
    this.memory.aim("small");
    this.memory.bind(`amb${slot}`);
    this.copy.draw({ uRect: [0, 0, 1, 1], uFeather: [1e-6, 1e-6], uAmount: 1, uTap: [1 / width, 1 / height] });
  }

  /** Fixa na cena os objetos que as respostas puseram, para liberar o lugar da segunda versão. */
  bake(orientation: Orientation, cells: readonly CellPatch[], into: BakeSlots): void {
    const { gl, memory } = this;
    const [centerX, centerY, spanX, spanY] = frameOnTable(orientation);
    this.compile();
    gl.enable(gl.BLEND);
    for (const layer of ["amb", "key", "height"] as const) {
      const slot = layer === "key" ? into.key : into.scene;
      const [width, height] = memory.aim(`${layer}${slot}`);
      memory.bind(`${layer}${other(slot)}`);
      for (const { rect, on } of cells) {
        const [x, y, across, down] = rect;
        const left = (x - across / 2 - centerX) / spanX + 0.5;
        const top = (centerY - y - down / 2) / spanY + 0.5;
        const [wide, tall] = [across / spanX, down / spanY];
        gl.viewport(left * width, top * height, wide * width, tall * height);
        this.copy.draw({
          uRect: [left, top, wide, tall],
          uFeather: [FEATHER_CM / across, FEATHER_CM / down],
          uAmount: on,
          uTap: [0, 0],
        });
      }
    }
    gl.disable(gl.BLEND);
  }

  draw(shot: Shot, crop: Crop, width: number, height: number): void {
    const { gl, memory } = this;
    this.compile();
    const values = uniformsOf(shot, crop, height);
    this.drawLeaves(shot, values);
    const { slot } = shot.table;
    const [first, second] = keySlots(shot);
    const back = shot.arriving?.slot ?? other(slot);
    const read: Texture[] = [
      `amb${slot}`,
      `amb${back}`,
      `key${first}`,
      `key${second}`,
      `height${slot}`,
      `height${back}`,
    ];
    read.push("extra", "small", "leaves", "noise", "glass");
    read.forEach((name, unit) => memory.bind(name, unit));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    this.picture.draw(values);
  }

  dispose(): void {
    this.memory.dispose();
  }

  private compile(): void {
    if (this.compiled) return;
    for (const program of [this.picture, this.leaves, this.copy]) program.finish();
    this.compiled = true;
  }

  /** As folhas só são refeitas quando o vento ou a direção da luz mudam. */
  private drawLeaves(shot: Shot, { uRay = [] }: Uniforms): void {
    const uPull = leafPull(shot);
    const signature = [shot.wind.strength, shot.wind.seconds, uPull, uRay].join();
    if (signature === this.wind) return;
    this.wind = signature;
    const { place, shape } = foliage(shot.wind.strength, shot.wind.seconds);
    this.memory.aim("leaves");
    this.leaves.draw({ uRay, uPull, uLeafPlace: place, uLeafShape: shape });
  }
}

/** Os mesmos sorteios de `grain` em compose.py, repetidos a cada 128 pontos: cor no RGB, prata no A. */
function grain(): Uint8Array {
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  for (let y = 0; y < NOISE_SIZE; y += 1) {
    for (let x = 0; x < NOISE_SIZE; x += 1) {
      [201, 301, 401, 101].forEach((seed, channel) => {
        const triangle = hash01(x, y, seed) + hash01(x, y, seed + 1);
        data[(y * NOISE_SIZE + x) * 4 + channel] = Math.round(triangle * 127.5);
      });
    }
  }
  return data;
}

/** A grade de sorteios de `value_noise` em compose.py: as duas ondulações do vidro, uma por canal. */
function glass(): Uint8Array {
  const data = new Uint8Array(GLASS_SIZE * GLASS_SIZE * 2);
  for (let index = 0; index < GLASS_SIZE * GLASS_SIZE; index += 1) {
    const [x, y] = [index % GLASS_SIZE, Math.floor(index / GLASS_SIZE)];
    data[index * 2] = Math.round(hash01(x, y, 3) * 255);
    data[index * 2 + 1] = Math.round(hash01(x, y, 4) * 255);
  }
  return data;
}
