import { describe, expect, it } from "vitest";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { FIELDS } from "@/domain/intake/questions";
import { canSkip, isSettledByChoice, neighborScreen, progress, resumeScreen, SCREENS, visibleFields } from "@/domain/intake/screens";
import type { Answers } from "@/domain/intake/types";

const indexOf = (id: string) => SCREENS.findIndex((screen) => screen.fields.some((field) => field.id === id));
const screenOf = (id: string) => SCREENS[indexOf(id)]!;
const ids = (id: string) => screenOf(id).fields.map((field) => field.id);

describe("divisão em telas", () => {
  it("mostra todas as perguntas, na ordem do questionário, em 14 telas", () => {
    expect(SCREENS.flatMap((screen) => screen.fields)).toEqual(FIELDS);
    expect(SCREENS).toHaveLength(14);
  });

  it("deixa as condicionais e as perguntas curtas junto da principal", () => {
    expect(ids("allergy")).toEqual(["allergy", "allergyFoods", "allergyReactions"]);
    expect(ids("birthDate")).toEqual(["birthDate", "sexAtBirth"]);
    expect(ids("pregnancy")).toEqual(["pregnancy"]);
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
    expect(neighborScreen(indexOf("conditions"), 1, answers)).toBe(indexOf("takesMedication"));
    expect(neighborScreen(indexOf("takesMedication"), -1, answers)).toBe(indexOf("conditions"));
    expect(neighborScreen(indexOf("conditions"), 1, { sexAtBirth: "Feminino" })).toBe(indexOf("pregnancy"));
  });

  it("conta só as perguntas que se aplicam", () => {
    expect(progress(0, {})).toEqual({ current: 1, total: 14 });
    expect(progress(indexOf("takesMedication"), { sexAtBirth: "Masculino" })).toEqual({ current: 6, total: 13 });
    expect(progress(SCREENS.length, {})).toEqual({ current: 14, total: 14 });
  });

  it("sai pelas duas pontas", () => {
    expect(neighborScreen(0, -1, {})).toBe(-1);
    expect(neighborScreen(SCREENS.length - 1, 1, {})).toBe(SCREENS.length);
  });

  it("retoma na última tela respondida", () => {
    expect(resumeScreen({})).toBe(0);
    expect(resumeScreen({ birthDate: "14/05/1992", goals: ["Emagrecer"] })).toBe(indexOf("goals"));
  });

  it("só deixa pular o que é opcional e está em branco", () => {
    expect(canSkip(screenOf("goals"), {})).toBe(false);
    expect(canSkip(screenOf("sleep"), {})).toBe(true);
    expect(canSkip(screenOf("sleep"), { sleep: "Bom" })).toBe(false);
  });

  it("avança sozinho apenas quando a escolha encerra a tela", () => {
    expect(isSettledByChoice(screenOf("exercises"), { exercises: "Não" })).toBe(true);
    expect(isSettledByChoice(screenOf("exercises"), { exercises: "Sim" })).toBe(false);
    expect(isSettledByChoice(screenOf("goals"), { goals: ["Emagrecer"] })).toBe(false);
  });
});
