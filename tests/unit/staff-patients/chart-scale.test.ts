import { describe, expect, test } from "vitest";
import { addDays } from "@/domain/scheduling/time";
import { axisOf, draw, hasChart, labelPlace, nearest, type MeasurePoint } from "@/features/staff/patients/chart-scale";

const points = (values: number[], methods: (string | null)[] = [], gap = 20): MeasurePoint[] =>
  values.map((value, index) => ({
    id: `p${index}`,
    day: addDays("2026-01-01", index * gap),
    value,
    method: methods[index] ?? null,
  }));

describe("quando há desenho", () => {
  test.each([
    [1, false],
    [2, false],
    [3, true],
    [60, true],
  ])("com %i pontos: %s", (amount, expected) => {
    expect(hasChart({ id: "weight", points: points(Array(amount).fill(70)) })).toBe(expected);
  });
  test("altura fica só na tabela, e três medidas do mesmo dia não são uma linha do tempo", () => {
    expect(hasChart({ id: "height", points: points([165, 165, 166]) })).toBe(false);
    expect(hasChart({ id: "weight", points: points([70, 71, 70], [], 0) })).toBe(false);
  });
});

describe("o eixo", () => {
  test("300 g não viram um precipício", () => {
    const { min, max } = axisOf([88.9, 89.2, 89]);
    expect(0.3 / (max - min)).toBeLessThan(0.05);
  });
  test.each([[[88.9, 94.2]], [[3, 3.1, 3.2]], [[25, 400]], [[17.6, 19.4]], [[71, 85]], [[70, 70, 70]]])(
    "%j cabe inteiro, com 3 a 6 marcas redondas e iguais",
    (values) => {
      const { min, max, ticks } = axisOf(values);
      expect(min).toBeLessThanOrEqual(Math.min(...values));
      expect(max).toBeGreaterThanOrEqual(Math.max(...values));
      expect(min).toBeGreaterThanOrEqual(0);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect([ticks[0], ticks.at(-1)]).toEqual([min, max]);
      expect(new Set(ticks.slice(1).map((tick, index) => tick - ticks[index]!)).size).toBe(1);
      expect(ticks.every(Number.isInteger)).toBe(true);
    },
  );
});

describe("o desenho", () => {
  test("a distância entre os pontos é a dos dias, e não a das consultas", () => {
    const [first, second, third] = points([70, 71, 72]);
    const { spots } = draw([
      first!,
      { ...second!, day: addDays(first!.day, 10) },
      { ...third!, day: addDays(first!.day, 40) },
    ]);
    expect(spots.map(({ x }) => x)).toEqual([0, 25, 100]);
  });

  test("trocou o jeito de medir: a linha para, e a troca tem lugar e nome", () => {
    const { strokes, changes } = draw(
      points([19, 18, 22, 21], ["Dobras", "dobras ", "Bioimpedância", "Bioimpedância"]),
    );
    expect(strokes.map((stroke) => stroke.map(({ id }) => id))).toEqual([
      ["p0", "p1"],
      ["p2", "p3"],
    ]);
    expect(changes).toEqual([{ x: expect.closeTo(66.67, 1), method: "Bioimpedância" }]);
  });

  test("método que ninguém anotou não é troca", () => {
    const { strokes, changes } = draw(points([70, 71, 72, 73], ["Balança", null, "Balança", null]));
    expect(strokes).toHaveLength(1);
    expect(changes).toEqual([]);
  });

  test("o toque acha o ponto mais perto", () => {
    const { spots } = draw(points([70, 71, 72]));
    expect([-5, 20, 30, 74, 140].map((x) => nearest(spots, x).id)).toEqual(["p0", "p0", "p1", "p1", "p2"]);
  });

  test("o número nunca cobre a linha", () => {
    const wave = Array.from({ length: 60 }, (_, index) => 78 + 6 * Math.sin(index / 8) + Math.sin(index * 2.1));
    for (const values of [wave, [94.2, 93.1, 92.6, 91, 90.4, 90.7, 89.5, 88.9], [70, 60, 70], [60, 70, 60]]) {
      const { spots, strokes } = draw(points(values));
      for (const spot of spots) {
        const place = labelPlace(strokes, spot);
        const left = spot.x - 0.27 * spot.x;
        const near = spots.filter(({ x }) => x >= left && x <= left + 27).map(({ y }) => y);
        if (place.isUnder) expect(place.y).toBeGreaterThanOrEqual(Math.max(...near));
        else expect(place.y).toBeLessThanOrEqual(Math.min(...near));
      }
    }
  });
});
