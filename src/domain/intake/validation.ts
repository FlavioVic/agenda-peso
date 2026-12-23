import { formatNumber } from "./answers";
import { FIELDS, FREQUENCIES, MEALS } from "./questions";
import type { Answers, AnswerValue, Entry, Field, Meal } from "./types";

const LIMITS = { text: 300, longtext: 3000, entries: 30 } as const;

export const isVisible = (field: Field, answers: Answers) => field.when?.(answers) ?? true;

export const optionsOf = (field: Field): readonly string[] => {
  if (field.kind === "multiple") return field.exclusive ? [...field.options, field.exclusive] : field.options;
  if (field.kind === "scale") return Array.from({ length: 11 }, (_, value) => String(value));
  return field.kind === "single" ? field.options : [];
};

/** Idade em anos completos a partir de "dd/mm/aaaa". NaN quando a data não existe ou está no futuro. */
export function ageFrom(birthDate: string, today: Date): number {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(birthDate);
  if (!match) return Number.NaN;
  const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const birth = new Date(year, month - 1, day);
  if (birth.getFullYear() !== year || birth.getMonth() !== month - 1 || birth > today) return Number.NaN;
  const hadBirthday = today.getMonth() > birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate());
  return today.getFullYear() - year - (hadBirthday ? 0 : 1);
}

const isEmpty = (value: AnswerValue | undefined) =>
  value === undefined || (typeof value === "string" ? !value.trim() : Array.isArray(value) && value.length === 0);

/** Mensagem de erro de um campo, ou null quando está tudo certo. */
export function fieldError(field: Field, answers: Answers, today: Date): string | null {
  if (!isVisible(field, answers)) return null;
  const value = answers[field.id];
  if (isEmpty(value)) return field.required ? "Esta resposta é necessária para seguir." : null;

  if (field.kind === "date") {
    const age = ageFrom(String(value), today);
    if (!(age >= 0 && age <= 120)) return "Confira a data. Use dia/mês/ano.";
  }
  if (field.kind === "number") {
    const parsed = Number(String(value).trim().replace(",", "."));
    if (!(parsed >= field.min && parsed <= field.max)) {
      return `Confira o número. Esperado entre ${formatNumber(field.min)} e ${formatNumber(field.max)}.`;
    }
  }
  return null;
}

const clip = (value: unknown, limit: number) => (typeof value === "string" ? value.trim().slice(0, limit) : "");
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

function cleanEntries(raw: unknown): Entry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, LIMITS.entries)
    .filter(isRecord)
    .map((item) => ({ name: clip(item.name, LIMITS.text), detail: clip(item.detail, LIMITS.text) }))
    .filter((item) => item.name || item.detail);
}

function cleanMeals(raw: unknown): Record<string, Meal> {
  const meals: Record<string, Meal> = {};
  if (!isRecord(raw)) return meals;
  for (const { id } of MEALS) {
    const meal = raw[id];
    if (!isRecord(meal)) continue;
    if (meal.eaten === "Não fiz") meals[id] = { eaten: "Não fiz" };
    if (meal.eaten === "Fiz") {
      meals[id] = {
        eaten: "Fiz",
        time: clip(meal.time, 5),
        place: clip(meal.place, LIMITS.text),
        food: clip(meal.food, LIMITS.longtext),
      };
    }
  }
  return meals;
}

function cleanValue(field: Field, raw: unknown): AnswerValue | undefined {
  switch (field.kind) {
    case "single":
    case "scale":
      return typeof raw === "string" && optionsOf(field).includes(raw) ? raw : undefined;
    case "multiple": {
      const chosen = Array.isArray(raw) ? optionsOf(field).filter((option) => raw.includes(option)) : [];
      if (field.exclusive && chosen.includes(field.exclusive)) return [field.exclusive];
      return chosen.length ? chosen : undefined;
    }
    case "entries": {
      const items = cleanEntries(raw);
      return items.length ? items : undefined;
    }
    case "meals": {
      const meals = cleanMeals(raw);
      return Object.keys(meals).length ? meals : undefined;
    }
    case "frequency": {
      if (!isRecord(raw)) return undefined;
      const valid = field.foods.flatMap(({ id }) => {
        const index = raw[id];
        return typeof index === "string" && /^\d$/.test(index) && Number(index) < FREQUENCIES.length ? [[id, index]] : [];
      });
      return valid.length ? Object.fromEntries(valid) : undefined;
    }
    default:
      return clip(raw, field.kind === "longtext" ? LIMITS.longtext : LIMITS.text) || undefined;
  }
}

export type ParsedAnswers = { ok: true; answers: Answers } | { ok: false; errors: Record<string, string> };

/**
 * Valida no servidor o que veio do navegador: guarda só perguntas conhecidas e visíveis,
 * com valores possíveis. As condições dependem de campos anteriores, por isso a ordem importa.
 */
export function parseAnswers(raw: unknown, today: Date): ParsedAnswers {
  const source = isRecord(raw) ? raw : {};
  const answers: Answers = {};
  const errors: Record<string, string> = {};
  for (const field of FIELDS) {
    if (!isVisible(field, answers)) continue;
    const value = cleanValue(field, source[field.id]);
    if (value !== undefined) answers[field.id] = value;
    const error = fieldError(field, answers, today);
    if (error) errors[field.id] = error;
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, answers };
}
