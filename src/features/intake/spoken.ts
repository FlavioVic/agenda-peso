import type { Answers } from "@/application/contracts";
import { intakeOptions } from "@/content/intake";
import { displayAnswer, sentence } from "@/domain/intake/display";
import { type ChoiceId, type FieldId, FIELDS, isChoice } from "@/domain/intake/fields";
import type { Question } from "@/domain/intake/questions";

const asks = (id: FieldId): id is ChoiceId => isChoice(FIELDS[id]);

/** Uma resposta nas palavras que a pessoa tocou, e não no termo que o nutricionista lê. */
function spoken(id: FieldId, answers: Answers): string | null {
  const value = answers[id];
  if (value === undefined || !asks(id)) return displayAnswer(id, answers);
  const labels: Record<string, string> = intakeOptions[id];
  return sentence([value].flat().map((option) => labels[option] ?? option));
}

/** Tudo o que a tela tem, em uma linha: "Sim. Camarão e frutos do mar. Coceira ou manchas na pele". */
export const spokenScreen = (questions: Question[], answers: Answers): string | null =>
  questions
    .map(({ id }) => spoken(id, answers)?.replaceAll("\n", ", "))
    .filter(Boolean)
    .join(". ") || null;
