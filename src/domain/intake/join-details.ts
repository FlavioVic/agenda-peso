import { type FieldId, FIELDS } from "./fields";
import type { ReportRow } from "./types";

/** De onde sai o "sim" e o campo que conta o resto. */
const DETAILS: Record<string, FieldId> = {
  takesMedication: "medications",
  allergy: "allergyFoods",
  exercises: "activities",
};

/** "Atividade física: sim" e, na coluna da resposta, qual é. Uma linha a menos para ler, sem esconder nada. */
export function joinDetails(rows: ReportRow[]): ReportRow[] {
  const joined: ReportRow[] = [];
  for (const row of rows) {
    const gate = joined.at(-1);
    const isDetail = gate !== undefined && DETAILS[gate.fieldId] === row.fieldId;
    if (isDetail && row.value !== null && gate.value === FIELDS.exercises.options.yes) {
      joined[joined.length - 1] = { ...row, label: `${gate.label}:\u00A0${gate.value.toLowerCase()}` };
    } else joined.push(row);
  }
  return joined;
}
