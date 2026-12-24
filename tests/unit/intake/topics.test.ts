import { describe, expect, it } from "vitest";
import { evidenceFrom } from "@/domain/intake/evidence";
import { topicsFor } from "@/domain/intake/topics";
import type { Answers } from "@/domain/intake/types";
import { complete, completeOnline } from "./examples";
import { answersWith, inPerson, minimal, online } from "./sample";

const topics = (answers: Answers, context = inPerson) => topicsFor(evidenceFrom(answers, context));
const raised = (answers: Answers, context = inPerson) =>
  topics(answers, context).flatMap(({ id, raised }) => (raised ? [id] : []));
const ALWAYS = ["weight_change", "gut"];

describe("perguntar na consulta", () => {
  it("nos três exemplos, traz o que o conteúdo diz", () => {
    expect(raised(complete)).toEqual([...ALWAYS, "labs", "routine", "drinks"]);
    expect(raised(completeOnline, online)).toEqual([...ALWAYS, "food_body", "labs", "routine", "drinks"]);
    expect(raised(minimal)).toEqual(["conditions", "day", ...ALWAYS, "family"]);
  });

  it("mudança de peso e intestino sobem sempre, porque nenhuma tela pergunta", () => {
    for (const [answers, context] of [
      [complete, inPerson],
      [completeOnline, online],
      [minimal, online],
    ] as const) {
      expect(raised(answers, context)).toEqual(expect.arrayContaining(ALWAYS));
    }
  });

  it("os oito assuntos fixos aparecem sempre, e os sem motivo ficam no fim", () => {
    const all = topics(complete);
    expect(all).toHaveLength(8);
    expect(all.map(({ raised: hasReason }) => hasReason)).toEqual([true, true, true, true, true, false, false, false]);
    expect(all.slice(-3).map(({ id }) => id)).toEqual(["food_body", "food_access", "family"]);
  });

  it("alergia sem reação contada vem antes de tudo", () => {
    const allergic = { allergy: "yes", allergyFoods: ["shellfish"] };
    expect(raised(answersWith(allergic))[0]).toBe("allergy_reaction");
    expect(raised(answersWith({ ...allergic, allergyReactions: ["unsure"] }))[0]).toBe("allergy_reaction");
    expect(raised(answersWith({ ...allergic, allergyReactions: ["skin"] }))).not.toContain("allergy_reaction");
  });

  it("peso e altura só ficam em aberto no on-line", () => {
    expect(raised(minimal, online)).toContain("measures");
    expect(raised(minimal, inPerson)).not.toContain("measures");
    expect(raised(answersWith({ weight: "70" }), online)).toContain("measures");
    expect(raised(answersWith({ weight: "70", height: "170" }), online)).not.toContain("measures");
  });

  it.each<[string, Answers]>([
    ["conditions", {}],
    ["family", {}],
    ["allergy_unknown", { allergy: "unsure" }],
    ["medication_names", { takesMedication: "yes" }],
    ["diabetes_medication", { conditions: ["diabetes"] }],
    ["sex_or_pregnancy", { sexAtBirth: "discuss" }],
    ["sex_or_pregnancy", { sexAtBirth: "female", pregnancy: "unsure" }],
    ["day", { morning: "Café", lunch: "Arroz", afternoon: "Nada" }],
    ["food_body", { obstacles: ["anxiety"] }],
    ["food_body", { eatingPattern: ["fasting"] }],
    ["food_body", { conditions: ["food_distress"] }],
    ["routine", { obstacles: ["no_cooking"] }],
    ["food_access", { obstacles: ["money"] }],
    ["drinks", { conditions: ["liver"] }],
    ["labs", { goals: ["improve_labs"] }],
  ])("%s sobe com %j", (id, change) => expect(raised(answersWith(change))).toContain(id));

  it("quem respondeu tudo e não puxou assunto deixa só os dois que ninguém perguntou", () => {
    const quiet = { ...complete, goals: ["health"], obstacles: ["weekends"], conditions: ["heart"], sleep: "good" };
    expect(raised(quiet)).toEqual(ALWAYS);
  });

  it("diabetes com remédio conhecido não pergunta como trata", () => {
    const change = { conditions: ["diabetes"], takesMedication: "yes" };
    expect(raised(answersWith({ ...change, medications: "Metformina" }))).not.toContain("diabetes_medication");
    expect(raised(answersWith({ ...change, medications: "Losartana" }))).toContain("diabetes_medication");
  });
});
