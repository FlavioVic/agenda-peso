import { type Field, type FieldId, FIELDS, isChoice } from "./fields";
import type { Answers } from "./types";

/** Para o meio da frase: "Kiwi" vira "kiwi", e quem escreveu "KIWI" fica com "KIWI". */
export const lowerFirst = (text: string) => text.replace(/^\p{Lu}(?!\p{Lu})/u, (letter) => letter.toLowerCase());

/** "Hipertensão, diabetes e anemia". Se um item já tem "e" dentro, só vírgulas, para não virar "trigo e soja e peixe". */
export function sentence(items: string[]) {
  const lower = items.map((item, index) => (index === 0 ? item : lowerFirst(item)));
  if (items.some((item) => item.includes(" e "))) return lower.join(", ");
  const last = lower.pop() ?? "";
  return lower.length > 0 ? `${lower.join(", ")} e ${last}` : last;
}

/** A resposta como o nutricionista lê. Opção que não existe mais aparece como foi guardada. */
export function displayAnswer(id: FieldId, answers: Answers): string | null {
  const field: Field = FIELDS[id];
  const value = answers[id];
  if (value === undefined) return null;
  const items = [value].flat();
  if (isChoice(field)) return sentence(items.map((item) => field.options[item] ?? item));
  const text = items.join(", ");
  if (field.kind === "number") return `${text.replace(".", ",")} ${field.unit}`;
  return field.kind === "date" ? text.split("-").reverse().join("/") : text;
}
