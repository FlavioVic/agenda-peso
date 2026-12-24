import type { Answers } from "@/application/contracts";
import { type FieldId, FIELDS } from "@/domain/intake/fields";
import { visibleQuestions } from "@/domain/intake/screens";
import type { AnswerValue, IntakeContext, ScreenId } from "@/domain/intake/types";
import { cleanAnswers, type Problem, screenProblems } from "@/domain/intake/validation";
import { type DateParts, dayOf, partsOf } from "@/features/ui";
import { ownFields } from "./flow";

/** As respostas como estão escritas agora, com data pela metade e vírgula. O domínio lê por `answersIn`. */
export type Typed = Answers;

export const toTyped = (answers: Answers): Typed =>
  typeof answers.weight === "string" ? { ...answers, weight: answers.weight.replace(".", ",") } : { ...answers };

/** Dia, mês e ano no mesmo texto, sem completar com zero: completar no meio da escrita mudaria o que a pessoa vê. */
export const writeDate = ({ day, month, year }: DateParts) => (day || month || year ? `${year}-${month}-${day}` : "");

/** Data sem uma das partes ainda não é resposta. Com as três e errada, é problema a mostrar. */
function readable({ birthDate, ...typed }: Typed): Answers {
  if (typeof birthDate !== "string") return typed;
  const parts = partsOf(birthDate);
  const isWhole = Boolean(parts.day && parts.month && parts.year);
  return isWhole ? { ...typed, birthDate: dayOf(parts) ?? birthDate } : typed;
}

export const answersIn = (typed: Typed, context: IntakeContext): Answers => cleanAnswers(readable(typed), context);

export const problemsIn = (screen: ScreenId, typed: Typed, context: IntakeContext): Problem[] =>
  screenProblems(screen, readable(typed), context);

export const questionsIn = (screen: ScreenId, typed: Typed, context: IntakeContext) =>
  visibleQuestions(screen, answersIn(typed, context), context);

/** Campo vazio não tem chave, para "não respondeu" ser uma coisa só. */
export function write(typed: Typed, id: FieldId, value: AnswerValue): Typed {
  const { [id]: _before, ...rest } = typed;
  return value.length > 0 ? { ...rest, [id]: value } : rest;
}

/** Ao sair da tela: o que perdeu a condição vai embora, o que está pela metade fica para a pessoa terminar. */
export function forgetHidden(screen: ScreenId, typed: Typed, context: IntakeContext): Typed {
  const visible = new Set<string>(questionsIn(screen, typed, context).map(({ id }) => id));
  const hidden = new Set<string>(ownFields(screen).filter((id) => !visible.has(id)));
  return Object.fromEntries(Object.entries(typed).filter(([id]) => !hidden.has(id)));
}

const isText = (id: string) => id in FIELDS && /text$/.test(FIELDS[id as FieldId].kind);
const same = (a: AnswerValue | undefined, b: AnswerValue | undefined) => JSON.stringify(a) === JSON.stringify(b);

function both(theirs: string, mine: string) {
  if (theirs.includes(mine)) return theirs;
  return mine.includes(theirs) ? mine : `${theirs}, ${mine}`;
}

/**
 * A pessoa respondeu em dois aparelhos. De cada pergunta fica o que mudou desde o ponto em comum. Mudou nos dois: texto
 * junta, e escolha fica com a deste aparelho, que é a que a pessoa está vendo.
 */
export function merge(common: Answers, theirs: Answers, mine: Answers): Answers {
  const merged: Answers = {};
  for (const id of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const [here, there] = [mine[id], theirs[id]];
    const isOnlyThere = same(here, common[id]);
    const areTexts = isText(id) && typeof here === "string" && typeof there === "string";
    const value = isOnlyThere ? there : areTexts && !same(there, common[id]) ? both(there, here) : here;
    if (value !== undefined) merged[id] = value;
  }
  return merged;
}
