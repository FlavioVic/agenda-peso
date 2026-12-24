import type { Answers } from "./types";

export type BmiBand = "low" | "adequate" | "over" | "obesity_1" | "obesity_2" | "obesity_3";

/** Uma casa já aqui, antes de classificar, para a faixa nunca contradizer o número que aparece. */
export function bmiOf({ weight, height }: Answers): number | null {
  if (weight === undefined || height === undefined) return null;
  return Math.round((Number(weight) / (Number(height) / 100) ** 2) * 10) / 10;
}

/** Faixas do SISVAN. A pessoa idosa tem as dela. Nulo para menor de 20 anos e gestante, que usam outra referência. */
export function classifyBmi(bmi: number, age: number | null, isPregnant: boolean): BmiBand | null {
  if (age === null || age < 20 || isPregnant) return null;
  if (age >= 60) return bmi <= 22 ? "low" : bmi < 27 ? "adequate" : "over";
  if (bmi < 18.5) return "low";
  if (bmi < 25) return "adequate";
  if (bmi < 30) return "over";
  if (bmi < 35) return "obesity_1";
  return bmi < 40 ? "obesity_2" : "obesity_3";
}
