import { keyAt, layerPath, sceneInfo } from "./catalog";
import { crop, density } from "./framing";
import { daylight, hourPosition, SUNSET } from "./light";
import { Painter } from "./painter";
import { readFrom, Shelf } from "./shelf";
import type { SceneSlot, Shot, Slot, WalkStep } from "./shot";

const SCENE = "booking";
/** Onde a faixa corta a mesa, de cima para baixo: o peso e a sombra dele ficam inteiros. */
const DOWN = 0.31;

/** Meias horas vizinhas nunca caem no mesmo lugar. */
const slotOf = (cell: number): SceneSlot => (cell % 2 === 0 ? 0 : 1);

export interface Still {
  show: (minutes: number) => void;
  stop: () => void;
}

/** A mesa de marcar em um canvas próprio, na luz do minuto. Desenha só quando o minuto ou o tamanho mudam. */
export function drawStill(canvas: HTMLCanvasElement, assets: string): Still | null {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  const info = sceneInfo(SCENE);
  if (!gl || !info) return null;
  const painter = new Painter(gl);
  painter.allocate("landscape");
  let minutes: number | null = null;
  let frame = 0;

  const shelf = new Shelf({
    read: readFrom(assets),
    upload: (slot, image, row, rows) => painter.upload(slot, image, row, rows),
    wake: () => schedule(),
  });

  /** As duas meias horas em volta do minuto, cada uma no seu lugar da memória. */
  const steps = (now: number): WalkStep[] => {
    const position = hourPosition(now);
    const before = Math.floor(position);
    const edges = position === before ? [before] : [before, before + 1];
    return edges.map((cell) => ({
      cell,
      weight: cell === before ? 1 - (position - before) : position - before,
      light: daylight(cell).light,
      key: slotOf(cell),
      sharp: 1,
    }));
  };

  const draw = () => {
    frame = 0;
    if (minutes === null || !canvas.clientWidth) return;
    const shown = steps(minutes);
    const files: (readonly [Slot, string])[] = [
      ["amb0", layerPath(SCENE, "landscape", "amb")],
      ["height0", layerPath(SCENE, "landscape", "height")],
      ...shown.map(({ cell }) => [`key${slotOf(cell)}`, layerPath(SCENE, "landscape", { key: keyAt(cell) })] as const),
    ];
    for (const [slot, path] of files) shelf.put(slot, path);
    shelf.pump(Infinity);
    if (!files.every(([slot, path]) => shelf.has(slot, path))) return;

    const { clientWidth, clientHeight } = canvas;
    const scale = density("landscape", clientWidth, clientHeight, devicePixelRatio);
    canvas.width = Math.round(clientWidth * scale);
    canvas.height = Math.round(clientHeight * scale);
    const [first, second] = shown;
    if (!first) return;
    const position = hourPosition(minutes);
    const shot: Shot = {
      orientation: "landscape",
      table: {
        slot: 0,
        key: first.key ?? 0,
        light: daylight(position).light,
        power: 1,
        air: 1,
        retreat: 0,
        opening: info.opening ?? 1,
        glow: 0,
      },
      arriving: null,
      shown: 0,
      blade: null,
      walk: second ? [first, second] : null,
      gnomon: position <= SUNSET ? (info.gnomon?.landscape ?? null) : null,
      cells: [],
      wind: { strength: 0, seconds: 0 },
    };
    painter.draw(shot, crop("landscape", clientWidth, clientHeight, DOWN), canvas.width, canvas.height);
    canvas.dataset.drawn = "";
  };

  const schedule = () => {
    frame ||= requestAnimationFrame(draw);
  };
  const observer = new ResizeObserver(schedule);
  observer.observe(canvas);

  return {
    show(next: number) {
      if (next === minutes) return;
      minutes = next;
      schedule();
    },
    stop() {
      observer.disconnect();
      cancelAnimationFrame(frame);
      shelf.forget();
      painter.dispose();
    },
  };
}
