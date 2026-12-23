import { describe, expect, it } from "vitest";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { FIELDS, MEALS } from "@/domain/intake/questions";
import { canSkip, isSettledByChoice, neighborScreen, resumeScreen, SCREENS, visibleFields } from "@/domain/intake/screens";
import type { Answers } from "@/domain/intake/types";

const indexOf = (id: string) => SCREENS.findIndex((screen) => screen.fields.some((field) => field.id === id));
const screenOf = (id: string) => SCREENS[indexOf(id)]!;
const ids = (id: string) => screenOf(id).fields.map((field) => field.id);
const mealScreen = (mealId: string) => SCREENS.find((screen) => screen.mealId === mealId)!;

describe("divisão em telas", () => {
  it("mostra todas as perguntas, na ordem do questionário", () => {
    expect([...new Set(SCREENS.flatMap((screen) => screen.fields))]).toEqual(FIELDS);
  });

  it("deixa as condicionais e as perguntas curtas junto da principal", () => {
    expect(ids("allergy")).toEqual(["allergy", "allergyFoods", "allergyReactions"]);
    expect(ids("bedtime")).toEqual(["bedtime", "wakeTime"]);
    expect(ids("pregnancy")).toEqual(["pregnancy", "pregnancyWeeks"]);
    expect(ids("menstruation")).toEqual(["menstruation"]);
  });

  it("tem uma tela por refeição", () => {
    expect(SCREENS.filter((screen) => screen.mealId).map((screen) => screen.mealId)).toEqual(MEALS.map((meal) => meal.id));
  });

  it("nunca abre uma tela visível sem a pergunta principal", () => {
    for (const screen of SCREENS) {
      const [first] = visibleFields(screen, EXAMPLE_ANSWERS);
      if (first) expect(first).toBe(screen.fields[0]);
    }
  });
});

describe("navegação", () => {
  it("pula, na ida e na volta, telas sem pergunta que se aplique", () => {
    const answers: Answers = { sexAtBirth: "Masculino" };
    expect(neighborScreen(indexOf("recentExams"), 1, answers)).toBe(indexOf("familyHistory"));
    expect(neighborScreen(indexOf("familyHistory"), -1, answers)).toBe(indexOf("recentExams"));
    expect(neighborScreen(indexOf("recentExams"), 1, { sexAtBirth: "Feminino" })).toBe(indexOf("pregnancy"));
  });

  it("sai pelas duas pontas", () => {
    expect(neighborScreen(0, -1, {})).toBe(-1);
    expect(neighborScreen(SCREENS.length - 1, 1, {})).toBe(SCREENS.length);
  });

  it("retoma na última tela respondida", () => {
    expect(resumeScreen({})).toBe(0);
    expect(resumeScreen({ name: "Ana", goals: ["Emagrecer"] })).toBe(indexOf("goals"));
    expect(SCREENS[resumeScreen({ yesterday: { lunch: { eaten: "Fiz" } } })]!.mealId).toBe("lunch");
  });

  it("só deixa pular o que é opcional e está em branco", () => {
    expect(canSkip(screenOf("name"), {})).toBe(false);
    expect(canSkip(screenOf("occupation"), {})).toBe(true);
    expect(canSkip(screenOf("occupation"), { occupation: "Professora" })).toBe(false);
    expect(canSkip(mealScreen("lunch"), { yesterday: { dinner: { eaten: "Fiz" } } })).toBe(true);
  });

  it("avança sozinho apenas quando a escolha encerra a tela", () => {
    expect(isSettledByChoice(screenOf("surgery"), { surgery: "Não" })).toBe(true);
    expect(isSettledByChoice(screenOf("surgery"), { surgery: "Sim" })).toBe(false);
    expect(isSettledByChoice(screenOf("goals"), { goals: ["Emagrecer"] })).toBe(false);
    expect(isSettledByChoice(mealScreen("lunch"), { yesterday: { lunch: { eaten: "Não fiz" } } })).toBe(true);
    expect(isSettledByChoice(mealScreen("lunch"), { yesterday: { lunch: { eaten: "Fiz" } } })).toBe(false);
  });
});
