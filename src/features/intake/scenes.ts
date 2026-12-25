import type { Answers, Minutes } from "@/application/contracts";
import { tableCells } from "@/domain/intake/table";
import type { IntakeContext, ScreenId } from "@/domain/intake/types";
import type { SceneId, StageState } from "@/features/stage";
import { nextPlace, type Place, questionAt } from "./flow";

export const MEALS = ["morning", "lunch", "afternoon", "evening"] as const;
export type Meal = (typeof MEALS)[number];

type Table = readonly [SceneId, Minutes];
const at = (hours: number, minutes = 0): Minutes => hours * 60 + minutes;

/** O que está na mesa em cada pergunta, e a que horas. O dia anda da folha do aceite, às 7h, até o caderno, às 22h30. */
const TABLES: Record<Exclude<ScreenId, "day">, Table> = {
  consent: ["consent", at(7)],
  goals: ["goals", at(8)],
  birth: ["birth", at(9)],
  obstacles: ["obstacles", at(10)],
  measures: ["measures", at(11)],
  conditions: ["conditions", at(12)],
  medication: ["medication", at(13)],
  allergy: ["allergy", at(14)],
  pattern: ["pattern", at(15)],
  activity: ["activity", at(17)],
  sleep: ["sleep", at(22)],
  message: ["message", at(22, 30)],
};

/** `day` volta para a manhã de propósito: é a pergunta sobre um dia inteiro. */
const MEAL_TABLES: Record<Meal, Table> = {
  morning: ["day-morning", at(7, 30)],
  lunch: ["day-lunch", at(12)],
  afternoon: ["day-afternoon", at(16)],
  evening: ["day-evening", at(20)],
};

const MOODS: Record<string, StageState["mood"]> = { good: "calm", poor: "restless" };

export interface TableContext {
  answers: Answers;
  /** A refeição que a pessoa está contando. */
  meal: Meal;
  /** Hora da consulta: é a luz da mesa do fim. */
  visitStart: Minutes;
}

export function stageFor(place: Place, { answers, meal, visitStart }: TableContext): StageState {
  if (place.view === "review" || place.view === "done")
    return { scene: "done", minutes: visitStart, cells: tableCells("done", answers) };
  const screen = place.view === "question" ? place.screen : "consent";
  const [scene, minutes] = screen === "day" ? MEAL_TABLES[meal] : TABLES[screen];
  const mood = screen === "sleep" && typeof answers.sleep === "string" ? MOODS[answers.sleep] : undefined;
  // Data pela metade não chega em `answers`: a vela só apaga com o aniversário inteiro.
  const isTold = screen === "birth" && answers.birthDate !== undefined;
  return {
    scene,
    minutes,
    cells: tableCells(screen, answers),
    ...(mood && { mood }),
    ...(isTold && { play: "blow-out" as const }),
  };
}

/** A mesa provável depois desta, para ela chegar enquanto a pessoa responde. */
export function nextStage(place: Place, table: TableContext, context: IntakeContext): StageState | undefined {
  if (place.view === "consent") return stageFor(questionAt("goals"), table);
  if (place.view !== "question") return undefined;
  const meal = place.screen === "day" && MEALS[MEALS.indexOf(table.meal) + 1];
  if (meal) return stageFor(place, { ...table, meal });
  return stageFor(nextPlace(place, table.answers, context) ?? { view: "done" }, table);
}
