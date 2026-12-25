import { layersOf } from "./catalog";
import { StageClock } from "./clock";
import { Director } from "./director";
import { isFirstVisit } from "./first-visit";
import { crop, density, type Framing, FRAMING_QUERY, framingNow, matches, type Orientation } from "./framing";
import { Pace } from "./pace";
import { openContext, Painter } from "./painter";
import { readFrom, Shelf } from "./shelf";
import type { Shot } from "./shot";
import { stageSwitch } from "./switches";
import type { StageState } from "./types";

/** O que está na tela: o desenho vivo, o pôster do HTML ou só a cor da sombra. */
export type StageView = "loading" | "canvas" | "poster" | "none";

/** A varredura de abertura só vale se tudo chegar neste tempo, contado desde o começo da página. */
const SWEEP_DEADLINE = 2000;
const HANDOVER = 100;
/** Em tela de 120 Hz a mesa anda a 60: o dobro de quadros só esquentaria o aparelho. A de 90 fica nos 90 dela. */
const SHORTEST_FRAME = 10;

interface EngineOptions {
  /** Endereço da pasta que tem `scenes/`. */
  assets: string;
  /** Uma vez por aparelho, o sol percorre o dia até a hora pedida. */
  sweeps: boolean;
}

/** O palco fora do React: um canvas, um contexto e um laço que só roda quando há o que mover. */
export class StageEngine {
  readonly clock = new StageClock();
  /** Quadros desenhados desde o começo. */
  frames = 0;
  /** Duração do último intervalo entre dois quadros seguidos, em milissegundos. */
  gap = 0;

  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private painter: Painter | null = null;
  private director: Director | null = null;
  private framing: Framing | null = null;
  private state: StageState | null = null;
  private next: StageState | null = null;
  private view: StageView = "loading";
  private opening: boolean | null = null;
  private declared = 0;
  private request = 0;
  private ticked = 0;
  private moving = false;
  private dirty = true;
  /** O quadro que está na tela, quando nada se move. */
  private still = "";
  private last: Shot | null = null;
  private drawn = false;
  private quality: "full" | "light" | "still" = "full";
  private pace = new Pace();
  private readonly listeners = new Set<() => void>();
  private readonly shelf: Shelf;

  constructor(readonly options: EngineOptions) {
    this.shelf = new Shelf({
      read: readFrom(options.assets),
      upload: (slot, image, row, rows) => this.painter?.upload(slot, image, row, rows),
      canDraw: () => this.painter?.isReady() ?? false,
      wake: () => this.wake(),
    });
  }

  // ---- o que o React usa ----

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  readonly getView = () => this.view;
  readonly getOpening = () =>
    (this.opening ??= this.options.sweeps && !matches("(prefers-reduced-motion: reduce)") && isFirstVisit());

  /**
   * Abre as imagens da primeira mesa enquanto o React monta a página: em celular lento, o canvas passaria cem
   * milissegundos esperando por elas. Chamar de novo não faz nada.
   */
  warm(state: StageState): void {
    const orientation = framingNow();
    if (this.canvas || orientation === "none") return;
    for (const path of layersOf(state, orientation, this.getOpening())) this.shelf.open(path);
  }

  attach(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    const detach = new AbortController();
    const { signal } = detach;
    const observer = new ResizeObserver(() => this.measure());
    observer.observe(canvas);
    signal.addEventListener("abort", () => observer.disconnect());
    for (const query of [
      ...Object.values(FRAMING_QUERY),
      "(forced-colors: active)",
      "(prefers-reduced-motion: reduce)",
    ])
      matchMedia(query).addEventListener("change", () => this.measure(), { signal });
    document.addEventListener("visibilitychange", () => this.wake(), { signal });
    for (const event of ["pointerdown", "keydown"] as const)
      addEventListener(event, () => this.touch(), { signal, passive: true });
    canvas.addEventListener("webglcontextlost", (event) => this.lose(event), { signal });
    canvas.addEventListener("webglcontextrestored", () => this.start(), { signal });
    this.measure();
    return () => {
      detach.abort();
      cancelAnimationFrame(this.request);
      this.request = 0;
      this.canvas = null;
    };
  }

  show(state: StageState, next: StageState | null = null): void {
    this.declared += 1;
    this.state = state;
    this.next = next;
    this.director?.show(state, next, this.clock.now());
    this.wake();
  }

  /** A tela saiu. Se outra não pedir cena logo em seguida, a mesa apaga. */
  leave(): void {
    const { declared } = this;
    setTimeout(() => {
      if (this.declared !== declared || !this.canvas) return;
      this.state = null;
      this.next = null;
      this.start();
    }, HANDOVER);
  }

  /** Quem fotografa anda no tempo à mão, com `clock.speed = 0`. */
  step(milliseconds: number): void {
    this.clock.advance(milliseconds);
    this.dirty = true;
    this.wake();
  }

  get stats() {
    return { bytes: this.shelf.bytes, textures: this.painter?.textures ?? 0, quality: this.quality };
  }

  // ---- tamanho e memória ----

  private measure(): void {
    const { canvas } = this;
    if (!canvas) return;
    const framing = framingNow();
    if (framing !== this.framing) {
      this.framing = framing;
      this.start();
    }
    if (this.director) this.director.calm = this.isCalm();
    this.resize();
  }

  private resize(): void {
    const { canvas, framing } = this;
    if (!canvas || !framing || framing === "none" || !canvas.clientWidth) return;
    const { clientWidth, clientHeight } = canvas;
    // Sem movimento não há quadro a economizar: a mesa parada volta a ter a definição toda.
    const screen = this.quality === "light" ? 1 : devicePixelRatio;
    const scale = density(framing, clientWidth, clientHeight, screen);
    const [width, height] = [Math.round(clientWidth * scale), Math.round(clientHeight * scale)];
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    // Mudar o tamanho limpa o canvas, e limpo ele é preto. O quadro que estava ali volta antes de a tela ser pintada.
    if (this.drawn && this.last) this.paint(this.last);
    this.dirty = true;
    this.wake();
  }

  /** Começa a mesa do zero: primeira vez, aparelho virado, contexto devolvido ou tela sem cena. */
  private start(): void {
    const { canvas, framing } = this;
    this.director = null;
    this.drawn = false;
    if (!canvas || !framing || framing === "none") return this.publish("none");
    this.gl ??= openContext(canvas);
    if (!this.gl) return this.publish("poster");
    if (this.gl.isContextLost()) return;
    this.painter ??= new Painter(this.gl);
    if (this.painter.allocate(framing)) this.shelf.forget();
    this.director = this.direct(this.painter, framing);
    if (this.view !== "loading") this.publish(this.state ? "loading" : "none");
    this.wake();
  }

  private isCalm(): boolean {
    return this.quality === "still" || stageSwitch() === "still" || matches("(prefers-reduced-motion: reduce)");
  }

  private direct(painter: Painter, orientation: Orientation): Director {
    const director = new Director(orientation, {
      shelf: this.shelf,
      shrink: (slot) => painter.shrink(slot),
      bake: (cells, into) => painter.bake(orientation, cells, into),
    });
    director.calm = this.isCalm();
    if (this.view === "loading" && this.getOpening()) {
      const left = SWEEP_DEADLINE - performance.now();
      director.sweep(this.clock.now() + left);
      setTimeout(() => this.closeOpening(), Math.max(0, left) + 1);
    }
    if (this.state) director.show(this.state, this.next, this.clock.now());
    return director;
  }

  /** Não deu tempo de o sol correr: o pôster passa para a hora da tela, e a mesa já abre nela. */
  private closeOpening(): void {
    this.wake();
    if (this.drawn) return;
    this.opening = false;
    for (const listener of this.listeners) listener();
  }

  private lose(event: Event): void {
    event.preventDefault();
    this.painter = null;
    this.director = null;
    this.drawn = false;
    this.shelf.forget();
    this.publish("poster");
  }

  /** O canvas aparece por cima do pôster, no mesmo enquadramento. O pôster só sai depois de coberto. */
  private reveal(): void {
    this.drawn = true;
    if (this.canvas) this.canvas.dataset.drawn = "";
    // Pelo relógio não dá: em aparelho lento a transição começa tarde, e sem o pôster atrás ela sai do escuro.
    const fades = this.canvas?.getAnimations().map(({ finished }) => finished) ?? [];
    void Promise.allSettled(fades).then(() => this.drawn && this.publish("canvas"));
  }

  private publish(view: StageView): void {
    this.view = view;
    if (view !== "canvas") delete this.canvas?.dataset.drawn;
    if (view === "poster" || view === "none") this.mark("ready");
    for (const listener of this.listeners) listener();
  }

  /** `data-stage` diz a quem testa ou fotografa se a mesa já parou. */
  private mark(status: "loading" | "moving" | "ready"): void {
    const root = this.canvas?.closest<HTMLElement>("[data-stage]");
    if (root && root.dataset.stage !== status) root.dataset.stage = status;
  }

  private touch(): void {
    this.director?.touch(this.clock.now());
  }

  // ---- o laço ----

  private wake(): void {
    if (this.request || !this.director || document.hidden) return;
    this.request = requestAnimationFrame((time) => this.tick(time));
  }

  private tick(time: number): void {
    this.request = 0;
    if (this.moving && time - this.ticked < SHORTEST_FRAME) return this.wake();
    this.ticked = time;
    const { director, painter, canvas, framing } = this;
    if (!director || !painter || !canvas || !framing || framing === "none" || document.hidden) return this.clock.rest();
    this.gap = this.clock.tick();
    const uploading = this.shelf.pump(this.drawn ? 2 : Infinity);
    const { shot, moving } = director.frame(this.clock.now());
    // Sem movimento a mesa muda de uma vez só: a fruta da resposta que acabou de chegar é um quadro novo, e único.
    const still = shot && !moving ? JSON.stringify(shot) : "";
    if (shot && (moving || this.moving || this.dirty || still !== this.still)) {
      this.paint(shot);
      this.dirty = false;
      if (!this.drawn) this.reveal();
    }
    const isJudged = moving && this.moving && !director.calm && stageSwitch() !== "full";
    if (isJudged && this.pace.isSlow(this.gap)) this.slowDown();
    this.moving = moving;
    this.still = still;
    this.mark(shot ? (moving ? "moving" : "ready") : "loading");
    if (moving || uploading) this.wake();
    else this.clock.rest();
  }

  private paint(shot: Shot): void {
    const { painter, canvas } = this;
    if (!painter || !canvas) return;
    painter.draw(shot, crop(shot.orientation, canvas.clientWidth, canvas.clientHeight), canvas.width, canvas.height);
    this.last = shot;
    this.frames += 1;
  }

  private slowDown(): void {
    this.quality = this.quality === "full" ? "light" : "still";
    this.measure();
  }
}
