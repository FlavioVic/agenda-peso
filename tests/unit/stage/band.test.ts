import { describe, expect, it } from "vitest";
import { bandCrop, bandFraming } from "@/features/stage/band";
import type { Orientation } from "@/features/stage/framing";
import { ray } from "@/features/stage/light";
import { CAMERA, LAMP, SUN } from "@/features/stage/light.generated";
import { MANIFEST } from "@/features/stage/manifest.generated";

/** Raio da bola do pegador: a sombra dela é a ponta da sombra do peso. */
const KNOB = 1.12;

interface Tip {
  x: number;
  y: number;
  wide: number;
  tall: number;
}

/** O alto do peso e, em cada luz, a elipse que a bola do pegador faz na mesa, em cm. */
function shadow(orientation: Orientation): { top: number; tips: Tip[] } {
  const [x, y, radius, height] = MANIFEST.booking.gnomon[orientation];
  const ball = height - KNOB;
  // No quadro do computador a faixa não mostra luz de antes das 8h.
  const day = SUN.filter(({ minutes }) => orientation === "portrait" || minutes >= 480).map((light): Tip => {
    const sun = ray(light);
    const long = KNOB * Math.hypot(1, sun.spread);
    return {
      x: x - sun.x * sun.spread * ball,
      y: y - sun.y * sun.spread * ball,
      wide: Math.hypot(long * sun.x, KNOB * sun.y),
      tall: Math.hypot(long * sun.y, KNOB * sun.x),
    };
  });
  const [lampX, lampY, lampZ] = LAMP.positionCm;
  const away = ball / (lampZ - ball);
  const lamp = { x: x + (x - lampX) * away, y: y + (y - lampY) * away, wide: 2 * KNOB, tall: 2 * KNOB };
  return { top: y + radius, tips: [...day, lamp] };
}

function shown(width: number, height: number) {
  const orientation = bandFraming(width, height);
  const { x, y, width: wide, height: high } = bandCrop(orientation, width, height);
  const frame = CAMERA.frames[orientation];
  const tall = (frame.spanCm * frame.height) / frame.width;
  const [left, top] = [frame.centerCm[0] + (x - 0.5) * frame.spanCm, frame.centerCm[1] + (0.5 - y) * tall];
  return { orientation, left, right: left + wide * frame.spanCm, top, bottom: top - high * tall };
}

describe("a faixa do painel", () => {
  it.each([
    [390, 180],
    [390, 140],
    [360, 180],
    [360, 140],
    [412, 140],
    [430, 140],
    [600, 140],
    [390, 242],
    [820, 180],
    [1184, 320],
    [1440, 300],
    [1440, 900],
    [1920, 1200],
  ])("em %i por %i o peso cabe com a sombra inteira, em qualquer hora", (width, height) => {
    const band = shown(width, height);
    const { top, tips } = shadow(band.orientation);
    expect(band.top).toBeGreaterThan(top);
    for (const { x, y, wide, tall } of tips) {
      expect(x - wide).toBeGreaterThan(band.left);
      expect(x + wide).toBeLessThan(band.right);
      expect(y - tall).toBeGreaterThan(band.bottom);
    }
  });

  it("no celular usa o quadro do celular, preso em cima quando há altura", () => {
    expect(shown(390, 180).orientation).toBe("portrait");
    expect(bandCrop("portrait", 390, 242).y).toBe(0);
    expect(shown(1184, 320).orientation).toBe("landscape");
  });
});
