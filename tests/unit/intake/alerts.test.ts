import { describe, expect, it } from "vitest";
import { alertsFor } from "@/domain/intake/alerts";
import { evidenceFrom } from "@/domain/intake/evidence";
import type { Answers } from "@/domain/intake/types";
import { cleanAnswers } from "@/domain/intake/validation";
import { complete, completeOnline, medicationCases, ruleCases } from "./examples";
import { answersWith, inPerson, minimal, online } from "./sample";

const alerts = (answers: Answers, context = online) => alertsFor(evidenceFrom(answers, context));
const ids = (answers: Answers, context = online) => alerts(answers, context).map(({ id }) => id);

describe("regras de atenção", () => {
  it.each(ruleCases)("$id dispara no caso dela e cala no parecido", ({ id, severity, fires, silent }) => {
    expect(alerts(fires).find((alert) => alert.id === id)?.severity).toBe(severity);
    expect(ids(silent)).not.toContain(id);
  });

  it("saem na ordem do dano: reação, glicose, relação com a comida, e menor de idade por último entre as críticas", () => {
    const everything: Answers = {
      goals: ["lose_weight"],
      birthDate: "2010-01-01",
      sexAtBirth: "female",
      pregnancy: "pregnant",
      conditions: ["kidney", "celiac", "food_distress", "bariatric"],
      takesMedication: "yes",
      medications: "Insulina, Marevan, Puran T4, Ozempic e metformina",
      allergy: "yes",
      allergyFoods: ["milk"],
      allergyReactions: ["breathing"],
    };
    expect(ids(everything)).toEqual([
      "severe_food_reaction",
      "hypoglycemia_risk",
      "food_distress",
      "pregnant",
      "warfarin",
      "kidney",
      "celiac",
      "minor",
      "glp1",
      "bariatric",
      "levothyroxine",
      "b12",
    ]);
  });

  it("nos três exemplos dão o que o conteúdo diz", () => {
    expect(ids(complete, inPerson)).toEqual(["hypoglycemia_risk", "food_reaction", "b12"]);
    expect(ids(completeOnline)).toEqual(["severe_food_reaction", "levothyroxine"]);
    expect(ids(minimal, inPerson)).toEqual([]);
  });

  it.each([
    ["16 anos", "2010-06-01", "42", ["minor"]],
    ["18 anos", "2008-02-01", "42", ["young_low_weight_wants_loss"]],
    ["19 anos", "2007-06-01", "42", ["young_low_weight_wants_loss"]],
    ["21 anos", "2005-06-01", "42", ["low_weight_wants_loss"]],
    ["18 anos com peso comum", "2008-02-01", "58", []],
  ])("quer emagrecer, 1,65 m, %s", (_, birthDate, weight, expected) => {
    const change = { goals: ["lose_weight"], birthDate, sexAtBirth: "female", weight, height: "165" };
    expect(ids(answersWith(change))).toEqual(expected);
  });

  it("peso baixo aos 18 e 19 anos sem querer emagrecer também aparece, menos na gestação", () => {
    const change = { birthDate: "2008-02-01", sexAtBirth: "female", weight: "42", height: "165" };
    expect(ids(answersWith(change))).toEqual(["low_weight"]);
    expect(ids(answersWith({ ...change, pregnancy: "pregnant" }))).toEqual(["pregnant"]);
  });
});

describe("o alimento no título", () => {
  const title = (change: Answers) => alerts(answersWith({ allergy: "yes", ...change }))[0]?.title;

  it("traz a lista marcada, com o nome escrito no lugar de outro", () => {
    expect(title({ allergyFoods: ["milk"] })).toBe("Comida que faz mal: leite");
    expect(title({ allergyFoods: ["milk", "egg", "other"], otherAllergyFood: "Kiwi" })).toBe(
      "Comida que faz mal: leite, ovo e kiwi",
    );
    expect(title({ allergyFoods: ["shellfish"], allergyReactions: ["swelling"] })).toBe(
      "Reação forte a comida: crustáceos e frutos do mar",
    );
  });

  it("não vira uma frase torta quando o próprio alimento já tem um e", () => {
    expect(title({ allergyFoods: ["wheat", "fish", "shellfish"] })).toBe(
      "Comida que faz mal: trigo e outros cereais com glúten, peixe, crustáceos e frutos do mar",
    );
  });

  it("respeita quem escreveu tudo em maiúscula", () => {
    expect(title({ allergyFoods: ["milk", "other"], otherAllergyFood: "KIWI" })).toBe(
      "Comida que faz mal: leite e KIWI",
    );
  });

  it("diz quando a pessoa não contou qual", () => {
    expect(title({ allergy: "unsure" })).toBe("Comida que faz mal: não disse qual");
    expect(title({ allergy: "unsure", allergyFoods: ["other"] })).toBe("Comida que faz mal: não disse qual");
  });
});

describe("remédio escrito como paciente escreve", () => {
  it.each(medicationCases)("%s", (medications, expected) => {
    expect(ids(answersWith({ takesMedication: "yes", medications }))).toEqual(expected);
  });

  it("não se perde com maiúscula, hífen, quebra de linha nem dose colada", () => {
    for (const medications of ["NOVO-RAPID 4UI", "losartana\nnovo\nrapid", "Insulina.", "(insulina)", "Ínsulina"]) {
      expect(ids(answersWith({ takesMedication: "yes", medications })), medications).toContain("hypoglycemia_risk");
    }
  });

  it("não confunde com palavra comum que começa igual", () => {
    expect(ids(answersWith({ takesMedication: "yes", medications: "Chá puramente natural" }))).toEqual([]);
  });

  it("não se perde com o que vem junto ao copiar da bula ou de um site", () => {
    for (const medications of ["Novolin™ N", "Novolin® N", "insu\u00adlina NPH", "Losartana\tInsulina"]) {
      const answers = cleanAnswers(answersWith({ takesMedication: "yes", medications }), online);
      expect(ids(answers), medications).toContain("hypoglycemia_risk");
    }
  });
});
