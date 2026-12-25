import { expect, test } from "vitest";
import type { Answers } from "@/application/contracts";
import { intake } from "@/content/intake";
import { FIELD_IDS } from "@/domain/intake/fields";
import { screensFor } from "@/domain/intake/screens";
import { tellAll } from "@/features/intake/told";

const inPerson = { mode: "in_person", today: "2027-03-10" } as const;
const online = { ...inPerson, mode: "online" } as const;
const said = (answers: Answers, screen: string) => {
  const telling = tellAll(answers, inPerson).told.find((item) => item.screen === screen);
  return telling && [telling.text, telling.more];
};

test("tudo o que se perguntou está na mesa: contado ou para a consulta", () => {
  for (const context of [inPerson, online]) {
    const answers = { goals: ["health"], sleep: "good", lunch: "Sopa" };
    const { told, meals, left } = tellAll(answers, context);
    const shown = [...told, ...left].map(({ screen }) => screen);
    expect(meals.map(({ text }) => text)).toEqual([null, "Sopa", null, null]);
    expect([...shown, "day", "consent"].sort()).toEqual(
      screensFor(context)
        .map(({ id }) => id)
        .sort(),
    );
  }
});

test("nada do que a pessoa escreveu some", () => {
  const written: Record<string, string> = {
    otherGoal: "Marmita",
    guardianName: "Rita",
    conditionDetails: "Desde 2020",
    medications: "Losartana",
    otherAllergyFood: "Morango",
    dislikes: "Fígado",
    activities: "Natação",
    morning: "Café",
    lunch: "Sopa",
    afternoon: "Pera",
    evening: "Ovo",
    message: "Oi",
  };
  const answers: Answers = {
    ...written,
    goals: ["other"],
    birthDate: "2015-04-18",
    sexAtBirth: "female",
    conditions: ["other"],
    takesMedication: "yes",
    allergy: "yes",
    allergyFoods: ["other"],
    eatingPattern: ["vegan"],
    exercises: "yes",
  };
  const { told, meals } = tellAll(answers, inPerson);
  const table = JSON.stringify([told, meals]).toLowerCase();
  for (const words of Object.values(written)) expect(table).toContain(words.toLowerCase());
  expect(Object.keys(written).filter((id) => !(FIELD_IDS as string[]).includes(id))).toEqual([]);
});

test('"não" e "nenhum" dizem a quê, sem a pergunta por perto', () => {
  const { without } = intake.review;
  expect(said({ takesMedication: "no" }, "medication")).toEqual([without.medication, null]);
  expect(said({ allergy: "no" }, "allergy")).toEqual([without.allergy, null]);
  expect(said({ exercises: "no" }, "activity")).toEqual([without.activity, null]);
  expect(said({ conditions: ["none"] }, "conditions")).toEqual([without.conditions, null]);
  expect(said({ obstacles: ["none"] }, "obstacles")).toEqual([without.obstacles, null]);
});

test("alergia mostra a comida em cima e o que a pessoa sente embaixo, também para quem não sabe", () => {
  const foods = { allergyFoods: ["shellfish"], allergyReactions: ["breathing"] };
  expect(said({ allergy: "yes", ...foods }, "allergy")).toEqual([
    "Camarão e frutos do mar",
    "Falta de ar ou garganta fechando",
  ]);
  expect(said({ allergy: "unsure", ...foods }, "allergy")).toEqual([
    "Não sei",
    "Camarão e frutos do mar. Falta de ar ou garganta fechando",
  ]);
});

test("quem toma remédio e não disse qual vê isso, e não um lugar vazio", () => {
  expect(said({ takesMedication: "yes" }, "medication")).toEqual([intake.review.unnamedMedication, null]);
  expect(said({ exercises: "yes" }, "activity")).toEqual([intake.review.unnamedActivity, null]);
});
