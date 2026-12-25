import type { Measure } from "@/domain/patient/types";

type Written = Pick<Measure, "unit" | "decimals">;

/** "91,0": sempre com as casas da medida, para as colunas alinharem e ninguém ler 91 como 910. */
export const numberText = (value: number, { decimals }: Written) => value.toFixed(decimals).replace(".", ",");

/** "91,0 kg", "27,9%" */
export const measureText = (value: number, measure: Written) =>
  `${numberText(value, measure)}${measure.unit === "%" ? "" : "\u00a0"}${measure.unit}`;
