import { describe, expect, it } from "vitest";
import { factsFrom } from "@/domain/intake/facts";
import { FIELDS } from "@/domain/intake/fields";
import { SCREENS } from "@/domain/intake/questions";
import { progressAt, screensFor, toggleOption, visibleQuestions } from "@/domain/intake/screens";
import { type Answers, SCREEN_IDS, type ScreenId } from "@/domain/intake/types";
import { isReadyToSend } from "@/domain/intake/validation";
import { answersWith, inPerson, minimal, online } from "./sample";

const shown = (screen: ScreenId, answers: Answers, context = inPerson) =>
  visibleQuestions(screen, answers, context).map(({ id }) => id);

describe("as telas", () => {
  it("são as do contrato, na mesma ordem", () => {
    expect(SCREENS.map(({ id }) => id)).toEqual(SCREEN_IDS);
  });

  it("usam cada campo uma vez só, e nenhum fica sem tela", () => {
    const used = SCREENS.flatMap(({ questions }) => questions.map(({ id }) => id));
    expect(new Set(used).size).toBe(used.length);
    expect([...used].sort()).toEqual(Object.keys(FIELDS).sort());
  });

  it("no presencial são 12, porque peso e altura se medem lá; no on-line, 13", () => {
    expect(screensFor(inPerson)).toHaveLength(12);
    expect(screensFor(inPerson).map(({ id }) => id)).not.toContain("measures");
    expect(screensFor(online).map(({ id }) => id)).toEqual(SCREEN_IDS);
  });

  it("contam o andamento depois do aceite", () => {
    expect(progressAt("goals", inPerson)).toEqual({ current: 1, total: 11 });
    expect(progressAt("message", inPerson)).toEqual({ current: 11, total: 11 });
    expect(progressAt("goals", online)).toEqual({ current: 1, total: 12 });
    expect(progressAt("conditions", online)).toEqual({ current: 5, total: 12 });
    expect(progressAt("consent", online)).toEqual({ current: 0, total: 12 });
  });

  it("só pedem cinco respostas: o resto pode ficar para a consulta", () => {
    const required = SCREENS.filter(({ optional }) => !optional).map(({ id }) => id);
    expect(required).toEqual(["consent", "goals", "birth", "medication", "allergy"]);
  });

  it("toda condição olha só para campo que vem antes", () => {
    const order = SCREENS.flatMap(({ questions }) => questions);
    order.forEach(({ id, when, required }, index) => {
      const read: string[] = [];
      const spy = new Proxy({} as Answers, {
        get: (_, field) => void read.push(String(field)),
      });
      const facts = factsFrom(spy, inPerson.today);
      when?.(facts);
      required?.(facts);
      const before = order.slice(0, index).map((question): string => question.id);
      expect(before, id).toEqual(expect.arrayContaining(read));
    });
  });
});

describe("as perguntas que aparecem", () => {
  it("abrem o detalhe só quando a resposta pede", () => {
    expect(shown("goals", minimal)).toEqual(["goals"]);
    expect(shown("goals", answersWith({ goals: ["other"] }))).toEqual(["goals", "otherGoal"]);
    expect(shown("medication", minimal)).toEqual(["takesMedication"]);
    expect(shown("medication", answersWith({ takesMedication: "yes" }))).toEqual(["takesMedication", "medications"]);
    expect(shown("activity", answersWith({ exercises: "yes" }))).toEqual(["exercises", "activities"]);
    expect(shown("activity", answersWith({ exercises: "no" }))).toEqual(["exercises"]);
  });

  it("perguntam a comida e a reação a quem disse sim e a quem não sabe", () => {
    expect(shown("allergy", minimal)).toEqual(["allergy"]);
    for (const allergy of ["yes", "unsure"]) {
      expect(shown("allergy", answersWith({ allergy }))).toEqual(["allergy", "allergyFoods", "allergyReactions"]);
    }
    expect(shown("allergy", answersWith({ allergy: "yes", allergyFoods: ["other"] }))).toContain("otherAllergyFood");
  });

  it("pedem detalhe da condição, menos para quem não tem nenhuma", () => {
    expect(shown("conditions", minimal)).toEqual(["conditions"]);
    expect(shown("conditions", answersWith({ conditions: ["none"] }))).toEqual(["conditions"]);
    expect(shown("conditions", answersWith({ conditions: ["anemia"] }))).toEqual(["conditions", "conditionDetails"]);
  });

  it.each([
    ["11 anos", "2014-12-24", false],
    ["12 anos hoje", "2014-12-23", true],
    ["55 anos", "1970-12-24", true],
    ["56 anos hoje", "1970-12-23", false],
  ])("gestação com %s", (_, birthDate, expected) => {
    expect(shown("birth", answersWith({ sexAtBirth: "female", birthDate })).includes("pregnancy")).toBe(expected);
  });

  it("quem come de tudo não é perguntado do que não come", () => {
    expect(shown("pattern", {})).toEqual(["eatingPattern", "dislikes"]);
    expect(shown("pattern", answersWith({ eatingPattern: ["vegan"] }))).toContain("dislikes");
    expect(shown("pattern", answersWith({ eatingPattern: ["everything"] }))).toEqual(["eatingPattern"]);
  });

  it("gestação só para quem respondeu feminino", () => {
    const birthDate = "1994-03-02";
    expect(shown("birth", answersWith({ sexAtBirth: "male", birthDate }))).not.toContain("pregnancy");
    expect(shown("birth", answersWith({ sexAtBirth: "discuss", birthDate }))).not.toContain("pregnancy");
  });

  it("pedem o responsável até a véspera dos 18 anos", () => {
    expect(shown("birth", answersWith({ birthDate: "2008-12-24" }))).toContain("guardianName");
    expect(shown("birth", answersWith({ birthDate: "2008-12-23" }))).not.toContain("guardianName");
    expect(shown("birth", {})).toEqual(["birthDate", "sexAtBirth"]);
  });
});

describe("mandar o que já respondeu", () => {
  it("só com as obrigatórias prontas", () => {
    expect(isReadyToSend(minimal, inPerson)).toBe(true);
    expect(isReadyToSend(minimal, online)).toBe(true);
    for (const id of Object.keys(minimal)) {
      const { [id]: _, ...rest } = minimal;
      expect(isReadyToSend(rest, inPerson), id).toBe(false);
    }
  });

  it("conta a obrigatória que uma resposta abriu", () => {
    expect(isReadyToSend(answersWith({ birthDate: "2010-01-01" }), inPerson)).toBe(false);
    expect(isReadyToSend(answersWith({ birthDate: "2010-01-01", guardianName: "Lia Prado" }), inPerson)).toBe(true);
    expect(isReadyToSend(answersWith({ allergy: "yes" }), inPerson)).toBe(false);
    expect(isReadyToSend(answersWith({ allergy: "unsure" }), inPerson)).toBe(true);
  });
});

describe("marcar e desmarcar opção", () => {
  it("marca na ordem da tela e desmarca no segundo toque", () => {
    expect(toggleOption("goals", ["health"], "eat_better")).toEqual(["eat_better", "health"]);
    expect(toggleOption("goals", ["eat_better", "health"], "health")).toEqual(["eat_better"]);
    expect(toggleOption("goals", [], "other")).toEqual(["other"]);
  });

  it("a exclusiva desmarca as outras, e qualquer outra desmarca a exclusiva", () => {
    expect(toggleOption("conditions", ["diabetes", "anemia"], "none")).toEqual(["none"]);
    expect(toggleOption("conditions", ["none"], "diabetes")).toEqual(["diabetes"]);
    expect(toggleOption("conditions", ["none"], "none")).toEqual([]);
    expect(toggleOption("eatingPattern", ["everything"], "vegan")).toEqual(["vegan"]);
  });
});
