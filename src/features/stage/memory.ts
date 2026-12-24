import type { Slot } from "./shot";

/** As quatro texturas grandes e as avulsas de `Slot`, mais as que o próprio pintor desenha. */
export type Texture = Slot | "small" | "leaves" | "noise" | "glass";
export type Size = readonly [number, number];

/** As texturas do palco, cada uma no seu lugar fixo. Trocar de cena escreve por cima, nunca cria outra. */
export class Memory {
  private readonly textures = new Map<Texture, WebGLTexture>();
  private readonly targets = new Map<Texture, WebGLFramebuffer>();
  private readonly sizes = new Map<Texture, Size>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    /** Unidade usada só para escrever, para não trocar o que o desenho lê. */
    private readonly spare: number,
  ) {}

  get count(): number {
    return this.textures.size;
  }

  sizeOf(name: Texture): Size {
    return this.sizes.get(name) ?? [1, 1];
  }

  /** Com `target`, também dá para desenhar dentro dela. */
  create(name: Texture, format: number, [width, height]: Size, target = false): void {
    const { gl } = this;
    gl.deleteTexture(this.textures.get(name) ?? null);
    const texture = gl.createTexture();
    this.textures.set(name, texture);
    this.sizes.set(name, [width, height]);
    this.bind(name);
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
    for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    if (!target) return;
    gl.deleteFramebuffer(this.targets.get(name) ?? null);
    const framebuffer = gl.createFramebuffer();
    this.targets.set(name, framebuffer);
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  }

  fill(name: Texture, format: number, data: Uint8Array): void {
    const { gl } = this;
    const [width, height] = this.sizeOf(name);
    this.bind(name);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, format, gl.UNSIGNED_BYTE, data);
  }

  /** Sobe algumas linhas de uma imagem. */
  upload(name: Texture, image: ImageBitmap, row: number, rows: number): void {
    const { gl } = this;
    this.bind(name);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, row);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, image.width, rows, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
  }

  bind(name: Texture, unit = this.spare): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, this.textures.get(name) ?? null);
  }

  /** O que for desenhado em seguida cai nesta textura. */
  aim(name: Texture): Size {
    const { gl } = this;
    const [width, height] = this.sizeOf(name);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets.get(name) ?? null);
    gl.viewport(0, 0, width, height);
    return [width, height];
  }

  dispose(): void {
    for (const texture of this.textures.values()) this.gl.deleteTexture(texture);
  }
}
