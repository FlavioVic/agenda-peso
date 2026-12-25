import { expect, test } from "vitest";
import { MEALS, nextStage, stageFor } from "@/features/intake/scenes";
import { questionAt } from "@/features/intake/flow";
import { screensFor } from "@/domain/intake/screens";

const context = { mode: "online", today: "2027-03-10" } as const;
const table = { answers: {}, meal: "morning", visitStart: 630 } as const;
const screens = screensFor(context).flatMap(({ id }) => (id === "consent" ? [] : [id]));

test("cada pergunta tem a própria mesa, e a luz só anda para a frente, menos no dia comum", () => {
  const stages = screens.map((screen) => ({ screen, ...stageFor(questionAt(screen), table) }));
  expect(new Set(stages.map(({ scene }) => scene)).size).toBe(screens.length);
  const hours = stages.filter(({ screen }) => screen !== "day").map(({ minutes }) => minutes);
  expect(hours).toEqual([...hours].sort((a, b) => a - b));
});

test("no dia comum, cada refeição leva a mesa para a hora dela", () => {
  const day = MEALS.map((meal) => stageFor(questionAt("day"), { ...table, meal }));
  expect(day.map(({ scene }) => scene)).toEqual(["day-morning", "day-lunch", "day-afternoon", "day-evening"]);
  expect(nextStage(questionAt("day"), table, context)?.scene).toBe("day-lunch");
  expect(nextStage(questionAt("day"), { ...table, meal: "evening" }, context)?.scene).toBe("sleep");
});

test("alergia, jeito de comer e atividade não reagem: a mesa não premia nem pune", () => {
  const answers = { allergy: "yes", eatingPattern: ["vegan"], exercises: "yes" };
  for (const screen of ["allergy", "pattern", "activity"] as const)
    expect(stageFor(questionAt(screen), { ...table, answers })).toEqual(stageFor(questionAt(screen), table));
});

test("no fim, a luz é a da consulta e a mesa mostra o que foi contado", () => {
  const answers = { lunch: "Arroz e feijão", exercises: "yes", sleep: "poor", allergy: "yes", takesMedication: "yes" };
  expect(stageFor({ view: "done" }, { ...table, answers })).toEqual({
    scene: "done",
    minutes: 630,
    cells: ["cup", "rope", "clock"],
  });
});

test("a vela apaga quando a data está escrita inteira, e só nessa mesa", () => {
  const told = { ...table, answers: { birthDate: "1988-05-20" } };
  expect(stageFor(questionAt("birth"), told).play).toBe("blow-out");
  expect(stageFor(questionAt("birth"), table).play).toBeUndefined();
  expect(stageFor(questionAt("goals"), told).play).toBeUndefined();
});
