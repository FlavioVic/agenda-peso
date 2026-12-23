import { entries, list, record, text } from "./answers";
import { MEALS, STEPS } from "./questions";
import type { Answers, Field, Meal } from "./types";
import { isVisible } from "./validation";

export interface Screen {
  stepIndex: number;
  title: string;
  hint?: string;
  fields: Field[];
  /** O recordatório tem uma tela por refeição. */
  mealId?: string;
  /** O título já faz a pergunta: o rótulo do primeiro campo fica só para leitores de tela. */
  titleIsQuestion: boolean;
}

const joinsPrevious = (field: Field) => field.screen === "same" || (!!field.when && field.screen !== "own");

function buildScreens(): Screen[] {
  const screens: Screen[] = [];
  STEPS.forEach((step, stepIndex) => {
    for (const field of step.fields) {
      const current = screens.at(-1);
      if (current?.stepIndex === stepIndex && joinsPrevious(field)) {
        current.fields.push(field);
        if (field.screen === "same") current.titleIsQuestion = false;
      } else if (field.kind === "meals") {
        for (const { id, label } of MEALS) {
          screens.push({ stepIndex, title: `${label} de ontem`, hint: field.hint, fields: [field], mealId: id, titleIsQuestion: true });
        }
      } else {
        screens.push({ stepIndex, title: field.title ?? field.label, hint: field.hint, fields: [field], titleIsQuestion: true });
      }
    }
  });
  return screens;
}

export const SCREENS = buildScreens();

export const visibleFields = (screen: Screen, answers: Answers) => screen.fields.filter((field) => isVisible(field, answers));

/**
 * Próxima tela com alguma pergunta que se aplica, na direção pedida.
 * Passar do fim devolve SCREENS.length; passar do começo, -1.
 */
export function neighborScreen(from: number, direction: 1 | -1, answers: Answers): number {
  let index = from + direction;
  while (SCREENS[index] && visibleFields(SCREENS[index]!, answers).length === 0) index += direction;
  return index;
}

function hasAnswer(field: Field, answers: Answers): boolean {
  switch (field.kind) {
    case "multiple":
      return list(answers, field.id).length > 0;
    case "entries":
      return entries(answers, field.id).some((item) => item.name || item.detail);
    case "meals":
    case "frequency":
      return Object.keys(record(answers, field.id)).length > 0;
    default:
      return text(answers, field.id) !== "";
  }
}

function isAnswered(screen: Screen, answers: Answers): boolean {
  if (screen.mealId) return !!record<Meal>(answers, screen.fields[0]!.id)[screen.mealId]?.eaten;
  return visibleFields(screen, answers).some((field) => hasAnswer(field, answers));
}

/** Uma tela opcional ainda em branco pode ser pulada. */
export const canSkip = (screen: Screen, answers: Answers) =>
  !isAnswered(screen, answers) && !visibleFields(screen, answers).some((field) => field.required);

/** Onde retomar um rascunho: a última tela respondida, ou a primeira de todas. */
export const resumeScreen = (answers: Answers) =>
  Math.max(
    0,
    SCREENS.findLastIndex((screen) => isAnswered(screen, answers)),
  );

/** Escolher uma opção responde a tela inteira, sem abrir outra pergunta: dá para avançar sozinho. */
export function isSettledByChoice(screen: Screen, answers: Answers): boolean {
  if (screen.mealId) return record<Meal>(answers, screen.fields[0]!.id)[screen.mealId]?.eaten === "Não fiz";
  const [only, ...others] = visibleFields(screen, answers);
  return others.length === 0 && (only?.kind === "single" || only?.kind === "scale") && hasAnswer(only, answers);
}
