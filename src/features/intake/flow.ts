import type { Answers, IntakeState } from "@/application/contracts";
import { type Question, SCREENS } from "@/domain/intake/questions";
import { screensFor, visibleQuestions } from "@/domain/intake/screens";
import { type IntakeContext, SCREEN_IDS, type ScreenId } from "@/domain/intake/types";

export type QuestionScreen = Exclude<ScreenId, "consent">;

/** Onde a pessoa está. É dado puro porque também mora no histórico do navegador. */
export type Place =
  | { view: "consent" | "review" | "done" }
  /** `fixing`: veio da lista de respostas e volta para ela. */
  | { view: "question"; screen: QuestionScreen; step: 1 | 2; fixing: boolean };

export type QuestionPlace = Extract<Place, { view: "question" }>;

export const questionAt = (screen: QuestionScreen, step: 1 | 2 = 1, fixing = false): QuestionPlace => ({
  view: "question",
  screen,
  step,
  fixing,
});

export const samePlace = (a: Place, b: Place) => placeId(a) === placeId(b);

/** Muda quando a tela muda: é o que troca o texto e leva o foco para o título. */
export const placeId = (place: Place) =>
  place.view === "question" ? [place.screen, place.step, place.fixing ? "fixing" : ""].join("-") : place.view;

const questionScreens = (context: IntakeContext) =>
  screensFor(context)
    .map(({ id }) => id)
    .filter((id) => id !== "consent");

/** A tela em que parou pode ter saído: consulta que passou de on-line a presencial não pergunta mais o peso. */
function stillThere(screen: ScreenId | null, context: IntakeContext): QuestionScreen {
  const screens = questionScreens(context);
  const from = screen ? SCREEN_IDS.indexOf(screen) : 0;
  return screens.find((id) => SCREEN_IDS.indexOf(id) >= from) ?? "message";
}

/** Abre onde parou, mesmo que antes dali haja pergunta deixada para a consulta. */
export function startAt(
  { consent, status, screenId }: Pick<IntakeState, "consent" | "status" | "screenId">,
  context: IntakeContext,
): Place {
  if (!consent.acceptedAt) return { view: "consent" };
  return status === "sent" ? { view: "review" } : questionAt(stillThere(screenId, context));
}

const hasSecondStep = (screen: ScreenId, answers: Answers, context: IntakeContext) =>
  visibleQuestions(screen, answers, context).some(({ step }) => step === 2);

export const inStep = (questions: Question[], step: 1 | 2) =>
  questions.filter((question) => (question.step ?? 1) === step);

/** Nulo depois da última pergunta: aí é mandar. */
export function nextPlace(place: QuestionPlace, answers: Answers, context: IntakeContext): Place | null {
  const { screen, step, fixing } = place;
  if (step === 1 && hasSecondStep(screen, answers, context)) return questionAt(screen, 2, fixing);
  if (fixing) return { view: "review" };
  const screens = questionScreens(context);
  const next = screens[screens.indexOf(screen) + 1];
  return next ? questionAt(next) : null;
}

/** Nulo na primeira pergunta: o aceite já foi dado. */
export function previousPlace(place: QuestionPlace, answers: Answers, context: IntakeContext): Place | null {
  const { screen, step, fixing } = place;
  if (step === 2) return questionAt(screen, 1, fixing);
  if (fixing) return { view: "review" };
  const screens = questionScreens(context);
  const previous = screens[screens.indexOf(screen) - 1];
  return previous ? questionAt(previous, hasSecondStep(previous, answers, context) ? 2 : 1) : null;
}

/** Ordem na conversa, para saber se o voltar do navegador foi para trás ou para a frente. */
export function rankOf(place: Place): number {
  if (place.view === "question") return SCREEN_IDS.indexOf(place.screen) * 2 + place.step + (place.fixing ? 100 : 0);
  return { consent: 0, done: 50, review: 60 }[place.view];
}

export const ownFields = (screen: ScreenId) =>
  SCREENS.filter(({ id }) => id === screen).flatMap(({ questions }) => questions.map(({ id }) => id));
