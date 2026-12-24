import type { Measure } from "./types";

/** O que o painel acompanha entre consultas. Os limites só pegam erro de digitação. */
export const MEASURES: readonly Measure[] = [
  { id: "weight", label: "Peso", unit: "kg", decimals: 1, min: 25, max: 400 },
  { id: "height", label: "Altura", unit: "cm", decimals: 1, min: 100, max: 230 },
  { id: "waist", label: "Cintura", unit: "cm", decimals: 1, min: 40, max: 250 },
  { id: "hip", label: "Quadril", unit: "cm", decimals: 1, min: 50, max: 250 },
  { id: "calf", label: "Panturrilha", unit: "cm", decimals: 1, min: 15, max: 80 },
  { id: "bodyFat", label: "Gordura corporal", unit: "%", decimals: 1, min: 3, max: 70 },
  { id: "muscleMass", label: "Massa muscular", unit: "kg", decimals: 1, min: 5, max: 120 },
];

/** O valor arredondado para as casas da medida, ou nulo quando ela não existe ou o número não é possível. */
export function normalizeMeasure<Input extends { measureId: string; value: number }>(input: Input): Input | null {
  const measure = MEASURES.find(({ id }) => id === input.measureId);
  if (!measure || !(measure.min <= input.value && input.value <= measure.max)) return null;
  return { ...input, value: Number(input.value.toFixed(measure.decimals)) };
}
