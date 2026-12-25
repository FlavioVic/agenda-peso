import { describe, expect, it } from "vitest";
import { buildReport } from "@/domain/intake/report";
import type { Answers, ReportSection } from "@/domain/intake/types";
import { parseAnswers } from "@/domain/intake/validation";
import { ok } from "@/domain/result";
import { complete, completeOnline } from "./examples";
import { answersWith, inPerson, minimal, online } from "./sample";

const submittedAt = "2026-12-20T14:00:00.000Z";
const report = (answers: Answers, context = inPerson, first = answers) =>
  buildReport({ version: first === answers ? 1 : 2, answers, submittedAt }, first, context);
const section = (answers: Answers, id: ReportSection["id"], context = inPerson) => {
  const found = report(answers, context).sections.find((item) => item.id === id);
  return { ...found!, rows: Object.fromEntries(found!.rows.map(({ fieldId, value }) => [fieldId, value])) };
};

describe("os três exemplos", () => {
  it.each([
    ["presencial", complete, inPerson],
    ["on-line", completeOnline, online],
    ["mínimo", minimal, inPerson],
  ] as const)("%s passa na validação sem mudar nada", (_, answers, context) => {
    expect(parseAnswers(answers, context)).toEqual(ok(answers));
  });

  it("presencial: 58 anos, sem número nenhum e com tudo respondido", () => {
    const result = report(complete);
    expect(result).toMatchObject({ version: 1, submittedAt, age: 58, guardianName: null, sexAtBirth: "Masculino" });
    expect(result.figures).toEqual([]);
    expect(result.sections.flatMap(({ unanswered }) => unanswered)).toEqual([]);
    expect(result.changes).toEqual([]);
  });

  it("on-line: 34 anos, IMC 26,9, sobrepeso", () => {
    const result = report(completeOnline, online);
    expect(result).toMatchObject({ age: 34, sexAtBirth: "Feminino" });
    expect(result.figures).toEqual([
      { id: "weight", label: "Peso informado", value: "71,4 kg", note: null },
      { id: "height", label: "Altura informada", value: "163 cm", note: null },
      { id: "bmi", label: "IMC", value: "26,9", note: "Sobrepeso" },
    ]);
  });

  it("mínimo: 41 anos, sem atenção, com o que ficou em branco numa linha por parte", () => {
    const result = report(minimal);
    expect(result).toMatchObject({ age: 41, alerts: [], figures: [] });
    expect(Object.fromEntries(result.sections.map(({ id, unanswered }) => [id, unanswered]))).toEqual({
      goal: ["Recado"],
      health: [],
      routine: ["O que atrapalha", "Jeito de comer", "Comidas que não come", "Atividade física", "Sono"],
      day: ["Manhã", "Almoço", "Tarde", "Noite"],
    });
  });
});

describe("as partes", () => {
  it("vêm na ordem de leitura, e cada campo na ordem das telas", () => {
    const { sections } = report(completeOnline, online);
    expect(sections.map(({ id, title }) => [id, title])).toEqual([
      ["goal", "Objetivo e recado"],
      ["health", "Saúde"],
      ["routine", "Rotina"],
      ["day", "Um dia comum"],
    ]);
    expect(sections.map(({ rows }) => rows.map(({ fieldId }) => fieldId))).toEqual([
      ["goals", "otherGoal", "message"],
      [
        "pregnancy",
        "conditions",
        "conditionDetails",
        "takesMedication",
        "medications",
        "allergy",
        "allergyFoods",
        "allergyReactions",
      ],
      ["obstacles", "eatingPattern", "dislikes", "exercises", "activities", "sleep"],
      ["morning", "lunch", "afternoon", "evening"],
    ]);
  });

  it("escrevem a resposta nas palavras do nutricionista e o texto livre como veio", () => {
    expect(section(completeOnline, "health", online).rows).toMatchObject({
      conditions: "Tireoide e gastrite ou refluxo",
      medications: "Levotiroxina 50 mcg, em jejum\nOmeprazol 20 mg, às vezes",
    });
    expect(section(completeOnline, "goal", online).rows).toMatchObject({
      goals: "Relação com a comida, ter mais disposição e outro",
    });
  });

  it("em saúde, o que ficou em branco tem a própria linha", () => {
    const { rows, unanswered } = section(answersWith({ takesMedication: "yes" }), "health");
    expect(rows).toMatchObject({ conditions: null, takesMedication: "Sim", medications: null, allergy: "Não" });
    expect(unanswered).toEqual([]);
  });

  it("pergunta que não apareceu não é pergunta sem resposta", () => {
    const { rows } = section(minimal, "health");
    for (const id of ["pregnancy", "medications", "conditionDetails", "allergyFoods", "allergyReactions"]) {
      expect(rows).not.toHaveProperty(id);
    }
  });

  it("nenhuma resposta fica fora do relatório", () => {
    const { sections, figures } = report(completeOnline, online);
    const shown = [
      ...sections.flatMap(({ rows }) => rows.map(({ fieldId }) => fieldId)),
      ...figures.map(({ id }) => id),
    ];
    const header = ["birthDate", "sexAtBirth"];
    expect(Object.keys(completeOnline).filter((id) => !shown.includes(id))).toEqual(header);
  });
});

describe("os números", () => {
  const bmi = (change: Answers) => report(answersWith(change), online).figures.at(-1);

  it("no on-line sem resposta, ficam em branco e dizem por que não há IMC", () => {
    expect(report(minimal, online).figures).toEqual([
      { id: "weight", label: "Peso informado", value: null, note: null },
      { id: "height", label: "Altura informada", value: null, note: null },
      { id: "bmi", label: "IMC", value: null, note: "Falta peso ou altura" },
    ]);
  });

  it("mostram o IMC sem faixa para menor de 20 anos e para gestante, com o motivo", () => {
    const size = { weight: "58", height: "165" };
    expect(bmi({ ...size, birthDate: "2008-02-01" })).toMatchObject({
      value: "21,3",
      note: "Sem faixa: antes dos 20 anos, usar a curva de IMC para idade",
    });
    expect(bmi({ ...size, birthDate: "1994-03-02", sexAtBirth: "female", pregnancy: "pregnant" })).toMatchObject({
      value: "21,3",
      note: "Sem faixa: na gestação, usar o peso de antes dela",
    });
  });

  it("dizem quando a faixa é a de pessoa idosa, que é outra", () => {
    const size = { weight: "62", height: "170" };
    expect(bmi({ ...size, birthDate: "1950-01-15" })?.note).toBe("Baixo peso, na faixa de 60 anos ou mais");
    expect(bmi({ ...size, birthDate: "1990-01-15" })).toMatchObject({ value: "21,5", note: "Adequado" });
    expect(bmi({ weight: "70", height: "167", birthDate: "1990-01-15" })?.value).toBe("25,1");
    expect(bmi({ weight: "72.25", height: "170", birthDate: "1990-01-15" })?.value).toBe("25,0");
  });
});

describe("menor de idade", () => {
  const young = answersWith({ birthDate: "2008-12-24", guardianName: "Lia Prado" });

  it("traz o responsável ao lado da idade", () => {
    expect(report(young)).toMatchObject({ age: 17, guardianName: "Lia Prado" });
  });

  it("depois do aniversário o responsável sai sozinho", () => {
    expect(report(young, { ...inPerson, today: "2026-12-24" })).toMatchObject({ age: 18, guardianName: null });
  });
});

describe("correção", () => {
  it("diz o que mudou desde a primeira versão, e só depois dela", () => {
    const corrected = answersWith({ allergy: "yes", allergyFoods: ["shellfish"] });
    expect(report(corrected, inPerson, minimal)).toMatchObject({
      version: 2,
      changes: [
        { fieldId: "allergy", before: "Não", after: "Sim" },
        { fieldId: "allergyFoods", before: null, after: "Crustáceos e frutos do mar" },
      ],
    });
  });
});

it("resposta guardada de uma pergunta que não existe mais não derruba o relatório", () => {
  const old: Answers = { ...minimal, bowel: "regular", conditions: ["gone"] };
  expect(section(old, "health").rows.conditions).toBe("gone");
});
