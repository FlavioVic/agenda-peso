import { describe, expect, it } from "vitest";

import { DIAL, dialPath, handAngle, handPath, PLATE, RESTING_MINUTES } from "@/design/geometry";

const points = (path: string) =>
  [...path.matchAll(/(?:M|L|A5 5 0 0 0 )(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));
const nodes = (path: string) => (path.match(/[MLHVAZ]/g) ?? []).length;

describe("símbolo", () => {
  it("o ponteiro lê a hora como um relógio", () => {
    expect(handAngle(0)).toBe(0);
    expect(handAngle(9 * 60)).toBe(270);
    expect(handAngle(15 * 60)).toBe(450);
  });

  it("ao meio-dia aponta para o prato", () => {
    expect(handPath(12 * 60)).toBe("M27 40A5 5 0 0 0 37 40L37 26A5 5 0 0 0 27 26Z");
  });

  it("fica dentro do mostrador em qualquer hora", () => {
    for (let minutes = 0; minutes < 720; minutes += 15) {
      const corners = points(handPath(minutes));
      expect(corners).toHaveLength(4);
      for (const { x, y } of corners) expect(Math.hypot(x - 32, y - 40)).toBeLessThan(24 - 4);
    }
  });

  it("cada forma tem no máximo 12 nós", () => {
    for (const path of [PLATE, DIAL, handPath(RESTING_MINUTES)]) expect(nodes(path)).toBeLessThanOrEqual(12);
    expect(dialPath().startsWith(DIAL)).toBe(true);
  });
});
