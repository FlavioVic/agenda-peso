import type { Answers, Entry, Meal } from "./types";

/** Leitura tipada das respostas. Ausência vira valor vazio, para as regras não repetirem checagens. */
export function text(answers: Answers, id: string): string {
  const value = answers[id];
  return typeof value === "string" ? value.trim() : "";
}

export function list(answers: Answers, id: string): string[] {
  const value = answers[id];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function entries(answers: Answers, id: string): Entry[] {
  const value = answers[id];
  return Array.isArray(value) ? value.filter((item): item is Entry => typeof item === "object" && item !== null) : [];
}

export function record<T extends string | Meal>(answers: Answers, id: string): Record<string, T | undefined> {
  const value = answers[id];
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, T>) : {};
}

/** Aceita vírgula decimal. Texto vazio ou inválido vira NaN. */
export function number(answers: Answers, id: string): number {
  const value = text(answers, id);
  return value ? Number(value.replace(",", ".")) : Number.NaN;
}

export const formatNumber = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
