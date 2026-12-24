import { describe, expect, it } from "vitest";
import { bmiOf, classifyBmi } from "@/domain/intake/bmi";

describe("IMC", () => {
  it("tem uma casa, e a faixa vem do número arredondado", () => {
    expect(bmiOf({ weight: "71.4", height: "163" })).toBe(26.9);
    expect(bmiOf({ weight: "72", height: "170" })).toBe(24.9);
    // 24,96 aparece como 25,0: a faixa não pode contradizer o número da tela.
    expect(bmiOf({ weight: "67.96", height: "165" })).toBe(25);
  });

  it("não existe sem os dois números", () => {
    expect(bmiOf({ weight: "70" })).toBeNull();
    expect(bmiOf({ height: "170" })).toBeNull();
    expect(bmiOf({})).toBeNull();
  });

  it.each([
    [18.4, "low"],
    [18.5, "adequate"],
    [24.9, "adequate"],
    [25, "over"],
    [29.9, "over"],
    [30, "obesity_1"],
    [34.9, "obesity_1"],
    [35, "obesity_2"],
    [39.9, "obesity_2"],
    [40, "obesity_3"],
  ])("adulto com %d: %s", (bmi, band) => {
    expect(classifyBmi(bmi, 20, false)).toBe(band);
    expect(classifyBmi(bmi, 59, false)).toBe(band);
  });

  it.each([
    [22, "low"],
    [22.1, "adequate"],
    [26.9, "adequate"],
    [27, "over"],
    [41, "over"],
  ])("a partir de 60 anos, com %d: %s", (bmi, band) => expect(classifyBmi(bmi, 60, false)).toBe(band));

  it("não classifica menor de 20 anos, gestante nem quem não disse a idade", () => {
    expect(classifyBmi(17, 19, false)).toBeNull();
    expect(classifyBmi(24, 30, true)).toBeNull();
    expect(classifyBmi(24, null, false)).toBeNull();
  });
});
