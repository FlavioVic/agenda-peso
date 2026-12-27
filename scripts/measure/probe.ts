/** O que o navegador conta de si mesmo. Roda dentro da página, antes de qualquer script dela. */
export interface Seen {
  paint: number;
  largest: number;
  shift: number;
  /** O pôster acabou de chegar. */
  poster: number;
  /** A mesa viva apareceu. */
  table: number;
  /** Um por toque: do dedo até o quadro seguinte na tela, e quanto disso é do nosso código, sem o tempo de desenhar. */
  taps: Record<number, { shown: number; ours: number }>;
  /** Tarefas de mais de 50 ms na linha principal: começo e duração. */
  long: [number, number][];
  contexts: number;
  draws: number;
  textureBytes: number;
  /** Cada `requestAnimationFrame` da página: quando começou e quanto custou. */
  frames: [number, number][];
}

declare global {
  interface Window {
    seen: Seen;
  }
}

type Shift = PerformanceEntry & { value: number; hadRecentInput: boolean };

/** Com `isDrawing` falso a mesa faz todas as contas e só não pinta: sem placa de vídeo, pintar custa 100 ms por quadro. */
export function probe(isDrawing: boolean): void {
  const seen: Seen = (window.seen = {
    paint: 0,
    largest: 0,
    shift: 0,
    poster: 0,
    table: 0,
    taps: {},
    long: [],
    contexts: 0,
    draws: 0,
    textureBytes: 0,
    frames: [],
  });
  const watch = <Entry extends PerformanceEntry>(type: string, read: (entry: Entry) => void, options = {}) =>
    new PerformanceObserver((list) => list.getEntries().forEach((entry) => read(entry as Entry))).observe({
      type,
      buffered: true,
      ...options,
    });
  watch("paint", ({ name, startTime }) => {
    if (name === "first-contentful-paint") seen.paint = startTime;
  });
  watch("largest-contentful-paint", ({ startTime }) => (seen.largest = startTime));
  watch<Shift>("layout-shift", ({ value, hadRecentInput }) => (seen.shift += hadRecentInput ? 0 : value));
  watch("longtask", ({ startTime, duration }) => seen.long.push([startTime, duration]));
  const tapped = ({ interactionId = 0, startTime, duration, processingEnd }: PerformanceEventTiming) => {
    if (!interactionId) return;
    const tap = (seen.taps[interactionId] ??= { shown: 0, ours: 0 });
    tap.shown = Math.max(tap.shown, duration);
    tap.ours = Math.max(tap.ours, processingEnd - startTime);
  };
  watch<PerformanceEventTiming>("event", tapped, { durationThreshold: 16 });

  document.addEventListener(
    "load",
    ({ target }) => {
      if (target instanceof HTMLImageElement && target.currentSrc.includes("/poster"))
        seen.poster ||= performance.now();
    },
    true,
  );
  new MutationObserver(() => {
    if (!seen.table && document.querySelector("canvas[data-drawn]")) seen.table = performance.now();
  }).observe(document, { subtree: true, childList: true, attributeFilter: ["data-drawn"] });

  const ask = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (paint) =>
    ask((time) => {
      const from = performance.now();
      paint(time);
      seen.frames.push([from, performance.now() - from]);
    });

  const canvas = HTMLCanvasElement.prototype;
  const { getContext } = canvas;
  const known = new WeakSet<object>();
  canvas.getContext = function (this: HTMLCanvasElement, ...asked: unknown[]) {
    const context = Reflect.apply(getContext, this, asked) as object | null;
    if (context instanceof WebGL2RenderingContext && !known.has(context)) {
      known.add(context);
      seen.contexts += 1;
    }
    return context;
  } as typeof getContext;

  const gl = WebGL2RenderingContext.prototype;
  const { drawArrays, texStorage2D, deleteTexture } = gl;
  const sizes = new WeakMap<WebGLTexture, number>();
  gl.drawArrays = function (...asked) {
    seen.draws += 1;
    if (isDrawing) drawArrays.apply(this, asked);
  };
  gl.texStorage2D = function (...asked) {
    const [, , format, width, height] = asked;
    const texture = this.getParameter(this.TEXTURE_BINDING_2D) as WebGLTexture;
    const bytes = width * height * ({ [this.R8]: 1, [this.RG8]: 2 }[format] ?? 4);
    sizes.set(texture, bytes);
    seen.textureBytes += bytes;
    texStorage2D.apply(this, asked);
  };
  gl.deleteTexture = function (texture) {
    if (texture) seen.textureBytes -= sizes.get(texture) ?? 0;
    deleteTexture.call(this, texture);
  };
}
