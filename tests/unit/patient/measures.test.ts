import { describe, expect, it } from "vitest";
import { MEASURES, normalizeMeasure } from "@/domain/patient/measures";

describe("medidas da consulta", () => {
  it("têm id único e limites que fazem sentido", () => {
    expect(new Set(MEASURES.map(({ id }) => id)).size).toBe(MEASURES.length);
    expect(MEASURES.every(({ min, max }) => 0 < min && min < max)).toBe(true);
  });

  it("guarda só as casas que a medida tem", () => {
    expect(normalizeMeasure({ measureId: "weight", value: 71.44 })).toEqual({ measureId: "weight", value: 71.4 });
    expect(normalizeMeasure({ measureId: "waist", value: 80 })).toEqual({ measureId: "waist", value: 80 });
  });

  it("aceita os limites e recusa o que passa deles, que costuma ser erro de digitação", () => {
    expect(normalizeMeasure({ measureId: "weight", value: 25 })?.value).toBe(25);
    expect(normalizeMeasure({ measureId: "weight", value: 400 })?.value).toBe(400);
    expect(normalizeMeasure({ measureId: "weight", value: 714 })).toBeNull();
    expect(normalizeMeasure({ measureId: "bodyFat", value: 0 })).toBeNull();
    expect(normalizeMeasure({ measureId: "weight", value: Number.NaN })).toBeNull();
  });

  it("recusa medida que não existe", () => expect(normalizeMeasure({ measureId: "neck", value: 35 })).toBeNull());
});
