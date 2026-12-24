import { fail, ok, type Result } from "../result";
import { ageOn, isDay } from "../scheduling/time";
import type { Day } from "../scheduling/types";
import { factsFrom } from "./facts";
import {
  type ChoiceField,
  type Field,
  type FieldId,
  FIELDS,
  isChoice,
  type NumberField,
  type TextField,
} from "./fields";
import { screensFor } from "./screens";
import type { Answers, AnswerValue, IntakeContext, ScreenId } from "./types";

export interface Problem {
  fieldId: FieldId;
  reason: "missing" | "invalid";
}

interface Reading {
  /** Sem valor é pergunta em branco. */
  value?: AnswerValue | undefined;
  isInvalid?: boolean;
}

/** Tudo o que é controle, menos a quebra de linha. */
const CONTROL = /(?!\n)\p{Cc}/gu;
/** A primeira metade de um emoji, quando o corte cai no meio dele. */
const HALF_LETTER = /[\uD800-\uDBFF]$/;

function readText({ kind, maxLength, isName }: TextField, raw: string): Reading {
  const typed = raw.replace(/\r\n?/g, "\n").replace(/\t/g, " ").replace(CONTROL, "");
  const text = (kind === "text" ? typed.replace(/\s+/g, " ") : typed).trim();
  // O rascunho guarda o que coube, para ninguém perder um texto inteiro por uma letra.
  const value = text.slice(0, maxLength).replace(HALF_LETTER, "").trimEnd() || undefined;
  const isNameless = Boolean(isName && value) && !/\p{L}/u.test(text);
  return { value, isInvalid: text.length > maxLength || isNameless };
}

function readNumber({ unit, min, max, decimals }: NumberField, raw: string): Reading {
  const typed = raw.replace(/\s*(kg|cm|m)?\s*$/i, "").trim();
  if (!typed) return {};
  if (!/^\d{1,3}([.,]\d{1,3})?$/.test(typed)) return { isInvalid: true };
  const number = Number(typed.replace(",", "."));
  // Quem escreve 1,63 pensou em metros.
  const value = Number((unit === "cm" && number <= max / 100 ? number * 100 : number).toFixed(decimals));
  return min <= value && value <= max ? { value: String(value) } : { isInvalid: true };
}

function readDate(maxAge: number, raw: string, today: Day): Reading {
  const day = raw.trim();
  if (!day) return {};
  return isDay(day) && day <= today && ageOn(day, today) <= maxAge ? { value: day } : { isInvalid: true };
}

/** Opção desconhecida é pergunta em branco, e não erro: a lista pode ter mudado depois que o rascunho foi salvo. */
function readChoice({ kind, options, exclusive }: ChoiceField, raw: unknown): Reading {
  if (kind === "single") return typeof raw === "string" && Object.hasOwn(options, raw) ? { value: raw } : {};
  const chosen = Array.isArray(raw) ? Object.keys(options).filter((option) => raw.includes(option)) : [];
  // "Diabetes" junto com "nenhum destes" fica com o diabetes: é o que não pode se perder.
  const value = chosen.length > 1 ? chosen.filter((option) => option !== exclusive) : chosen;
  return value.length > 0 ? { value } : {};
}

function readAnswer(field: Field, raw: unknown, today: Day): Reading {
  if (isChoice(field)) return readChoice(field, raw);
  if (typeof raw !== "string" && typeof raw !== "number") return {};
  if (field.kind === "number") return readNumber(field, String(raw));
  return field.kind === "date" ? readDate(field.maxAge, String(raw), today) : readText(field, String(raw));
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Lê as telas em ordem e só aceita pergunta conhecida que apareceu para a pessoa. Cada condição é conferida
 * contra o que já foi aceito, então apagar uma resposta leva embora, em cadeia, tudo o que dependia dela.
 */
function readAll(raw: unknown, context: IntakeContext) {
  const source = isRecord(raw) ? raw : {};
  const answers: Answers = {};
  const problems: (Problem & { screenId: ScreenId })[] = [];
  for (const { id: screenId, questions } of screensFor(context)) {
    for (const { id: fieldId, when, required } of questions) {
      const facts = factsFrom(answers, context.today);
      if (when && !when(facts)) continue;
      const typed = Object.hasOwn(source, fieldId) ? source[fieldId] : undefined;
      const { value, isInvalid } = readAnswer(FIELDS[fieldId], typed, context.today);
      if (value !== undefined) answers[fieldId] = value;
      if (isInvalid) problems.push({ screenId, fieldId, reason: "invalid" });
      else if (value === undefined && required?.(facts)) problems.push({ screenId, fieldId, reason: "missing" });
    }
  }
  return { answers, problems };
}

/** Para o rascunho e para cada mudança na tela: limpa, normaliza e apaga o que perdeu a condição. */
export const cleanAnswers = (raw: unknown, context: IntakeContext): Answers => readAll(raw, context).answers;

/** Para o envio: aponta o primeiro campo com problema, na ordem das telas. */
export function parseAnswers(raw: unknown, context: IntakeContext): Result<Answers, "invalid"> {
  const { answers, problems } = readAll(raw, context);
  const [first] = problems;
  return first ? fail("invalid", { fieldId: first.fieldId }) : ok(answers);
}

/** Já dá para mandar? As obrigatórias estão respondidas e nada está errado. */
export const isReadyToSend = (raw: unknown, context: IntakeContext) => readAll(raw, context).problems.length === 0;

export const screenProblems = (id: ScreenId, raw: unknown, context: IntakeContext): Problem[] =>
  readAll(raw, context)
    .problems.filter(({ screenId }) => screenId === id)
    .map(({ fieldId, reason }) => ({ fieldId, reason }));
