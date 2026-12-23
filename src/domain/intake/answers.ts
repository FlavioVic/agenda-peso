import type { Answers } from "./types";

/** Leitura tipada das respostas. Ausência vira valor vazio, para as regras não repetirem checagens. */
export function text(answers: Answers, id: string): string {
  const value = answers[id];
  return typeof value === "string" ? value.trim() : "";
}

export function list(answers: Answers, id: string): string[] {
  const value = answers[id];
  return Array.isArray(value) ? value : [];
}

/** Aceita vírgula decimal. Texto vazio ou inválido vira NaN. */
export function number(answers: Answers, id: string): number {
  const value = text(answers, id);
  return value ? Number(value.replace(",", ".")) : Number.NaN;
}

export const formatNumber = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });
