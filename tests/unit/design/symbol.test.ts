import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { GRID, SYMBOL, SYMBOL_SMALL } from "@/design/geometry";

/** Fim de cada trecho: em um arco, o par que vale é o último. */
const points = (path: string) =>
  [...path.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)|A[\d.]+ [\d.]+ 0 [01] [01] (-?[\d.]+) (-?[\d.]+)/g)].map(
    ([, x, y, arcX, arcY]) => ({ x: Number(x ?? arcX), y: Number(y ?? arcY) }),
  );
const shapes = (path: string) => path.split(/(?=M)/).map(points);
const box = (path: { x: number; y: number }[]) => {
  const [xs, ys] = [path.map(({ x }) => x), path.map(({ y }) => y)];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

/** Peso com a argola, furo da argola e folha: nesta ordem. */
function pieces(body: string) {
  const [metal = [], hole = [], leaf = [], ...rest] = shapes(body);
  if (rest.length > 0) throw new Error("peça a mais no corpo");
  return { metal, hole, leaf };
}

describe.each([
  ["grande", SYMBOL],
  ["pequeno", SYMBOL_SMALL],
])("símbolo %s", (_, drawing) => {
  const { metal, leaf } = pieces(drawing.body);

  it("é simétrico: peso torto não assenta", () => {
    for (const { x, y } of [...metal, ...leaf]) {
      const mirrored = [...metal, ...leaf].some(
        (other) => Math.abs(GRID - x - other.x) < 0.03 && Math.abs(y - other.y) < 0.03,
      );
      expect(mirrored, `${x} ${y}`).toBe(true);
    }
  });

  it("a folha continua a lateral do peso depois do corte", () => {
    const [above, below] = [box(metal), box(leaf)];
    const slope = (metal.find(({ y }) => y === above.bottom)?.x ?? 0) - 32;
    expect(below.top - above.bottom).toBeGreaterThan(3);
    expect(Math.abs(slope)).toBeLessThan((leaf[1]?.x ?? 0) - 32);
  });

  it("a caixa declarada é a do desenho", () => {
    const { left, right, top, shoulder, base } = drawing.box;
    const [above, below] = [box(metal), box(leaf)];
    expect(below.bottom).toBe(base);
    expect(metal[0]?.y).toBe(shoulder);
    // Nas curvas, a borda passa um pouco do último ponto anotado.
    expect(Math.abs(below.left - left)).toBeLessThan(0.3);
    expect(Math.abs(below.right - right)).toBeLessThan(0.3);
    expect(above.top).toBeGreaterThan(top);
  });

  it("tem cinco casas livres e um dia marcado, todos dentro da folha", () => {
    const days = shapes(drawing.days);
    expect(days).toHaveLength(5);
    const { top, bottom } = box(leaf);
    for (const day of [...days.map(box), box(points(drawing.chosen))]) {
      expect(day.top).toBeGreaterThan(top + 2);
      expect(day.bottom).toBeLessThan(bottom - 2);
      expect(day.left).toBeGreaterThan(box(leaf).left + 8);
      expect(day.right).toBeLessThan(box(leaf).right - 8);
    }
  });
});

it("em 16 px, corte e casas caem no pixel inteiro", () => {
  const { metal, leaf } = pieces(SYMBOL_SMALL.body);
  const edges = [box(metal).bottom, box(leaf).top, box(leaf).bottom];
  const cells = [...shapes(SYMBOL_SMALL.days), points(SYMBOL_SMALL.chosen)].map(box);
  for (const edge of [...edges, ...cells.flatMap(({ left, right, top, bottom }) => [left, right, top, bottom])]) {
    expect(edge % (GRID / 16)).toBe(0);
  }
});

it.each(["symbol-light", "symbol-dark", "signature-light", "signature-dark"])("%s.svg usa o desenho atual", (name) => {
  const file = readFileSync(`public/brand/${name}.svg`, "utf8");
  expect(file).toContain(SYMBOL.body);
  expect(file).toContain(SYMBOL.chosen);
});

it("o ícone da aba usa o desenho pequeno", () => {
  expect(readFileSync("src/app/icon.svg", "utf8")).toContain(SYMBOL_SMALL.body);
});
