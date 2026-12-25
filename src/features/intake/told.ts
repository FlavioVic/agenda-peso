import type { Answers } from "@/application/contracts";
import { fullDate } from "@/content/format";
import { intake, intakeFields, intakeOptions } from "@/content/intake";
import { displayAnswer, lowerFirst, sentence } from "@/domain/intake/display";
import type { ChoiceId } from "@/domain/intake/fields";
import { screensFor } from "@/domain/intake/screens";
import type { IntakeContext } from "@/domain/intake/types";
import type { QuestionScreen } from "./flow";
import { type Meal, MEALS } from "./scenes";

/** Uma coisa que a pessoa contou, pronta para pôr na mesa: a resposta, e embaixo o que a completa. */
export interface Telling {
  screen: QuestionScreen;
  subject: string;
  text: string;
  more: string | null;
}

export interface MealTelling {
  meal: Meal;
  subject: string;
  text: string | null;
}

const { subjects, without, unnamedMedication, unnamedActivity, guardian, leftOut } = intake.review;

const joined = (parts: (string | null)[], between = ". ") => parts.filter(Boolean).join(between) || null;

/** As opções nas palavras que a pessoa tocou. O que ela escreveu em "Outra coisa" toma o lugar da opção. */
function chosen(id: ChoiceId, answers: Answers, other?: string | null): string | null {
  const labels: Record<string, string> = intakeOptions[id];
  const picked = [answers[id] ?? []].flat();
  if (picked.length === 0) return null;
  return sentence(picked.map((option) => (option === "other" && other ? other : (labels[option] ?? option))));
}

type Said = readonly [text: string | null, more?: string | null];

/** Cada tela em uma frase que se entende sem a pergunta. */
const SAY: Record<Exclude<QuestionScreen, "day">, (answers: Answers, written: Written) => Said> = {
  goals: (answers, written) => [chosen("goals", answers, written("otherGoal"))],
  birth: ({ birthDate, ...answers }, written) => [
    typeof birthDate === "string" ? fullDate(birthDate) : null,
    joined([
      chosen("sexAtBirth", answers),
      answers.pregnancy === "none" ? without.pregnancy : chosen("pregnancy", answers),
      written("guardianName") && `${guardian} ${written("guardianName")}`,
    ]),
  ],
  obstacles: (answers) => [answers.obstacles?.includes("none") ? without.obstacles : chosen("obstacles", answers)],
  measures: (_, written) => [joined([written("weight"), written("height")], ", ")],
  conditions: (answers, written) => [
    answers.conditions?.includes("none") ? without.conditions : chosen("conditions", answers),
    written("conditionDetails"),
  ],
  medication: ({ takesMedication }, written) => [
    takesMedication === "yes"
      ? (written("medications") ?? unnamedMedication)
      : takesMedication === "no"
        ? without.medication
        : null,
  ],
  allergy: (answers, written) => {
    if (answers.allergy === "no") return [without.allergy];
    const foods = chosen("allergyFoods", answers, written("otherAllergyFood"));
    const reactions = chosen("allergyReactions", answers);
    return answers.allergy === "unsure" ? [chosen("allergy", answers), joined([foods, reactions])] : [foods, reactions];
  },
  pattern: (answers, written) => {
    const [pattern, dislikes] = [chosen("eatingPattern", answers), written("dislikes")];
    const out = dislikes && `${leftOut} ${lowerFirst(dislikes)}`;
    return pattern ? [pattern, out] : [out];
  },
  activity: ({ exercises }, written) => [
    exercises === "yes" ? (written("activities") ?? unnamedActivity) : exercises === "no" ? without.activity : null,
  ],
  sleep: (answers) => [chosen("sleep", answers)],
  message: (_, written) => [written("message")],
};

type Written = (id: Parameters<typeof displayAnswer>[0]) => string | null;

/** Tudo o que há para rever, na ordem das perguntas: o que foi contado, o dia comum e o que ficou para a consulta. */
export function tellAll(answers: Answers, context: IntakeContext) {
  const written: Written = (id) => displayAnswer(id, answers);
  const told: Telling[] = [];
  const left: { screen: QuestionScreen; subject: string }[] = [];
  const meals: MealTelling[] = MEALS.map((meal) => ({
    meal,
    subject: intakeFields[meal].label,
    text: written(meal),
  }));
  for (const { id: screen } of screensFor(context)) {
    if (screen === "consent") continue;
    const subject = subjects[screen];
    const [text, more = null] = screen === "day" ? [null] : SAY[screen](answers, written);
    if (text) told.push({ screen, subject, text, more });
    else if (screen !== "day" || meals.every((meal) => !meal.text)) left.push({ screen, subject });
  }
  return { told, meals: meals.some(({ text }) => text) ? meals : [], left };
}
