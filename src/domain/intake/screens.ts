import { factsFrom } from "./facts";
import { type ChoiceField, type ChoiceId, FIELDS, type OptionOf, optionsOf } from "./fields";
import { type Question, type Screen, SCREENS } from "./questions";
import type { Answers, IntakeContext, ScreenId } from "./types";

export const screensFor = (context: IntakeContext): Screen[] => SCREENS.filter(({ when }) => when?.(context) ?? true);

export function visibleQuestions(id: ScreenId, answers: Answers, { today }: IntakeContext): Question[] {
  const facts = factsFrom(answers, today);
  return SCREENS.filter((screen) => screen.id === id).flatMap(({ questions }) =>
    questions.filter(({ when }) => when?.(facts) ?? true),
  );
}

/** "3 de 11". O aceite não conta: nele, `current` é 0. */
export function progressAt(id: ScreenId, context: IntakeContext) {
  const screens = screensFor(context);
  return { current: screens.findIndex((screen) => screen.id === id), total: screens.length - 1 };
}

/** O toque numa opção de várias escolhas: a exclusiva fica sozinha, e qualquer outra a desmarca. */
export function toggleOption<Id extends ChoiceId>(id: Id, chosen: readonly string[], option: OptionOf<Id>) {
  const { exclusive }: ChoiceField = FIELDS[id];
  if (chosen.includes(option)) return optionsOf(id).filter((item) => item !== option && chosen.includes(item));
  if (option === exclusive) return [option];
  return optionsOf(id).filter((item) => item === option || (item !== exclusive && chosen.includes(item)));
}
