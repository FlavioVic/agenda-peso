import { bandCrop, bandFraming } from "./band";
import { keyAt, layerPath, sceneInfo } from "./catalog";
import { density } from "./framing";
import { daylight, hourPosition, SUNSET } from "./light";
import { openContext, Painter } from "./painter";
import { readFrom, Shelf } from "./shelf";
import type { SceneSlot, Shot, Slot, WalkStep } from "./shot";

const SCENE = "booking";
/** Do minuto para o seguinte a sombra anda sem se notar. Uma hora diferente dissolve. */
const JUMP = 5;
const DISSOLVE = 200;
/** Às 7h, no quadro do computador, a ponta da sombra passa da beirada da imagem: antes das 8h vale a luz das 8h. */
const EARLIEST = { landscape: 480, portrait: 420 };

/** Meias horas vizinhas nunca caem no mesmo lugar. */
const slotOf = (cell: number): SceneSlot => (cell % 2 === 0 ? 0 : 1);

export interface Still {
  show: (minutes: number) => void;
  stop: () => void;
}

/** A foto do quadro de agora fica por cima do novo e some. */
function dissolve(canvas: HTMLCanvasElement): void {
  const before = canvas.cloneNode() as HTMLCanvasElement;
  before.getContext("2d")?.drawImage(canvas, 0, 0);
  canvas.after(before);
  before.animate({ opacity: [1, 0] }, { duration: DISSOLVE, easing: "ease-out" }).onfinish = () => before.remove();
}

/** A mesa de marcar em um canvas próprio, na luz do minuto. Desenha só quando o minuto ou o tamanho mudam. */
export function drawStill(canvas: HTMLCanvasElement, assets: string): Still | null {
  // O quadro continua legível depois de pintado, para o próximo poder dissolver nele.
  const gl = openContext(canvas, { preserveDrawingBuffer: true });
  const info = sceneInfo(SCENE);
  if (!gl || !info) return null;
  const painter = new Painter(gl);
  let minutes: number | null = null;
  let drawn: number | null = null;
  let frame = 0;

  const shelf = new Shelf({
    read: readFrom(assets),
    upload: (slot, image, row, rows) => painter.upload(slot, image, row, rows),
    canDraw: () => painter.isReady(),
    wake: () => schedule(),
  });

  /** As duas meias horas em volta do minuto, cada uma no seu lugar da memória. */
  const steps = (now: number): WalkStep[] => {
    const position = hourPosition(now);
    const before = Math.floor(position);
    // Do anoitecer em diante só a cor muda: o abajur não anda.
    if (position > SUNSET)
      return [{ cell: before, weight: 1, light: daylight(position).light, key: slotOf(before), sharp: 1 }];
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
    const { clientWidth, clientHeight } = canvas;
    const framing = bandFraming(clientWidth, clientHeight);
    if (painter.allocate(framing, true)) shelf.forget();
    const time = Math.max(minutes, EARLIEST[framing]);
    const shown = steps(time);
    const files: (readonly [Slot, string])[] = [
      ["amb0", layerPath(SCENE, framing, "amb")],
      ["height0", layerPath(SCENE, framing, "height")],
      ...shown.map(({ cell }) => [`key${slotOf(cell)}`, layerPath(SCENE, framing, { key: keyAt(cell) })] as const),
    ];
    for (const [slot, path] of files) shelf.put(slot, path);
    if (shelf.pump(Infinity)) schedule();
    if (!files.every(([slot, path]) => shelf.has(slot, path))) return;

    if (drawn !== null && Math.abs(minutes - drawn) > JUMP) dissolve(canvas);
    drawn = minutes;
    const scale = density(framing, clientWidth, clientHeight, devicePixelRatio);
    canvas.width = Math.round(clientWidth * scale);
    canvas.height = Math.round(clientHeight * scale);
    const [first, second] = shown;
    if (!first) return;
    const position = hourPosition(time);
    const shot: Shot = {
      orientation: framing,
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
      gnomon: position <= SUNSET ? (info.gnomon?.[framing] ?? null) : null,
      cells: [],
      wind: { strength: 0, seconds: 0 },
    };
    painter.draw(shot, bandCrop(framing, clientWidth, clientHeight), canvas.width, canvas.height);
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
