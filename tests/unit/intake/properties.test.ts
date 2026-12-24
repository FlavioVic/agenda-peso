import { describe, expect, it } from "vitest";
import { type Field, FIELD_IDS, FIELDS, isChoice } from "@/domain/intake/fields";
import { buildReport } from "@/domain/intake/report";
import { screensFor, visibleQuestions } from "@/domain/intake/screens";
import type { Answers, IntakeContext, IntakeReport } from "@/domain/intake/types";
import { cleanAnswers, isReadyToSend, parseAnswers } from "@/domain/intake/validation";
import { createRandom, type Random } from "../scheduling/random";
import { inPerson, letters, minimal, online } from "./sample";

const ROUNDS = 2_000;
const TEXTS = [
  "Nada",
  " Pão \n\n com ovo ",
  "",
  "  ",
  "\t",
  `${letters(999)} ${letters(9)}`,
  `${letters(299)}\n${letters(9)}`,
];
const NUMBERS = ["71,4", "163", "1,63", "9", "999", "setenta"];
const DATES = ["1968-11-30", "1992-04-18", "2008-12-24", "2010-02-29", "2030-01-01", "ontem"];

/** O que pode chegar pela rede: metade das perguntas, com respostas boas, ruins e fora de hora. */
function randomAnswers(random: Random) {
  const answer = (field: Field): unknown => {
    if (!isChoice(field)) return random.pick(field.kind === "number" ? NUMBERS : field.kind === "date" ? DATES : TEXTS);
    const options = [...Object.keys(field.options), "gone"];
    return field.kind === "single" ? random.pick(options) : random.list(4, () => random.pick(options));
  };
  return Object.fromEntries(FIELD_IDS.filter(() => random.chance(0.6)).map((id) => [id, answer(FIELDS[id])]));
}

const visibleIds = (answers: Answers, context: IntakeContext) =>
  screensFor(context).flatMap(({ id }) =>
    visibleQuestions(id, answers, context).map((question): string => question.id),
  );

/** Todo campo que o nutricionista consegue ver, em qualquer lugar do relatório. */
const reportedIds = ({ sections, figures }: IntakeReport) => [
  ...["birthDate", "sexAtBirth", "guardianName"],
  ...sections.flatMap(({ rows }) => rows.map(({ fieldId }) => fieldId)),
  ...figures.map(({ id }) => id),
];

describe(`em ${ROUNDS} anamneses sorteadas`, () => {
  const random = createRandom(2027);
  const rounds = Array.from({ length: ROUNDS }, () => {
    const context = random.pick([inPerson, online]);
    // Metade já traz as obrigatórias, para o envio também ter o que aceitar.
    const raw = { ...randomAnswers(random), ...(random.chance(0.5) && minimal) };
    return { context, raw, answers: cleanAnswers(raw, context) };
  });

  it("limpar o que já está limpo não muda nada", () => {
    for (const { answers, context } of rounds) expect(cleanAnswers(answers, context)).toEqual(answers);
  });

  it("só sobra resposta de pergunta que apareceu, e nenhuma fica fora do relatório", () => {
    for (const { answers, context } of rounds) {
      const kept = Object.keys(answers);
      expect(visibleIds(answers, context)).toEqual(expect.arrayContaining(kept));
      const report = buildReport({ version: 1, answers, submittedAt: "2026-12-20T14:00:00.000Z" }, answers, context);
      expect(reportedIds(report)).toEqual(expect.arrayContaining(kept));
    }
  });

  it("o envio aceita exatamente o que a tela diz que está pronto, e guarda o mesmo que o rascunho", () => {
    let sent = 0;
    for (const { raw, answers, context } of rounds) {
      const result = parseAnswers(raw, context);
      expect(result.ok).toBe(isReadyToSend(raw, context));
      if (!result.ok) continue;
      expect(result.value).toEqual(answers);
      sent++;
    }
    expect(sent).toBeGreaterThan(ROUNDS / 20);
  });
});
