import { useSyncExternalStore } from "react";
import type { PatientAppointment } from "@/application/contracts";
import { allergyReactionStep, intake as words, intakeScreens } from "@/content/intake";
import { BackIcon } from "@/design";
import { FIELDS, type FieldId } from "@/domain/intake/fields";
import { SCREENS } from "@/domain/intake/questions";
import { progressAt } from "@/domain/intake/screens";
import { firstName } from "@/domain/patient/name";
import { Button } from "@/features/ui";
import { DayFields } from "./day-fields";
import { inStep, nextPlace, previousPlace, type QuestionPlace } from "./flow";
import styles from "./intake.module.css";
import { Leave } from "./leave";
import { QuestionFields } from "./question-fields";
import { questionsIn } from "./typed";
import type { Intake } from "./use-intake";
import { noticeOf, type ScreenView } from "./views";

const TOUCH = "(pointer: coarse)";
const watchTouch = (listener: () => void) => {
  const query = matchMedia(TOUCH);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
/** Só teclado de celular tem microfone. */
export const useTouch = () =>
  useSyncExternalStore(
    watchTouch,
    () => matchMedia(TOUCH).matches,
    () => false,
  );

const isWritten = (id: FieldId) => !("options" in FIELDS[id]);
const MISSING: Partial<Record<FieldId, { missing?: string; invalid?: string }>> = words.problems;

export function questionView(
  { intake, appointment }: { intake: Intake; appointment: PatientAppointment },
  { screen, step, fixing }: QuestionPlace,
  isTouch: boolean,
): ScreenView {
  const { typed, answers, context, moment, problems, waiting, meal } = intake;
  const place = { view: "question", screen, step, fixing } as const;
  const all = SCREENS.filter(({ id }) => id === screen).flatMap(({ questions }) => inStep(questions, step));
  const visible = inStep(questionsIn(screen, typed, context), step);
  const { title, hint } = step === 2 ? allergyReactionStep : intakeScreens[screen];
  const { current, total } = progressAt(screen, context);
  const isBusy = waiting !== null;

  // Faltando, o rebaixo do botão diz o que falta. Errado, o botão existe e, tocado, mostra onde.
  const missing = problems.find(({ reason }) => reason === "missing");
  const isBlank = visible.every(({ id }) => typed[id] === undefined);
  const next = nextPlace(place, answers, context);
  const label = !next ? words.send(firstName(appointment.professionalName)) : isBlank ? words.discuss : words.next;

  return {
    title,
    hint: screen === "day" && meal && isTouch ? words.dictation : hint,
    progress: fixing ? null : words.progress(current, total),
    // Com opções na tela, a ação fica presa embaixo, à vista. Só de escrever, ela vem logo depois do campo.
    hasField: screen !== "day" && all.every(({ id }) => isWritten(id)),
    onSubmit: intake.advance,
    saved: intake.isConnected && moment.isSaved ? words.saving.done : null,
    // Vazio, o lugar do aviso fica guardado: nada anda quando a internet cai.
    status: !intake.isConnected ? words.saving.waiting : moment.hasMoreBelow ? words.moreBelow : null,
    exit: !fixing && !moment.isLeaving && (
      <Button look="text" disabled={isBusy} autoFocus={moment.hasStayed} onClick={intake.askToLeave}>
        {words.leave.open}
      </Button>
    ),
    children: (
      <>
        {noticeOf(intake)}
        {screen === "day" ? (
          <DayFields typed={typed} meal={meal} onMeal={intake.setMeal} onAnswer={intake.answer} />
        ) : (
          <QuestionFields
            questions={all}
            visible={visible}
            typed={typed}
            context={context}
            problems={moment.checks > 0 ? problems : []}
            onAnswer={intake.answer}
            onBelow={intake.setBelow}
          />
        )}
      </>
    ),
    ...(moment.isLeaving
      ? {
          action: (
            <Leave
              canSend={intake.canSend}
              waiting={waiting === "leave" ? words.saving.now : waiting === "send" ? words.sending : null}
              isBusy={isBusy}
              onLater={intake.leave}
              onSend={() => void intake.send()}
              onStay={intake.stay}
            />
          ),
        }
      : {
          back: previousPlace(place, answers, context) && (
            <div className={styles.back}>
              <Button look="text" icon={<BackIcon size="1.5rem" />} disabled={isBusy} onClick={intake.back}>
                <span className={styles.unseen}>{words.back}</span>
              </Button>
            </div>
          ),
          action: (
            // Deixar para a consulta é uma saída, e não o convite: o latão só chega com a resposta, no mesmo lugar e tamanho.
            <Button
              type="submit"
              look={isBlank && next && !missing ? "hollow" : "main"}
              wide
              disabled={Boolean(missing)}
              waiting={waiting === "send" ? words.sending : null}
            >
              {missing ? MISSING[missing.fieldId]?.missing?.replace(/\.$/, "") : label}
            </Button>
          ),
        }),
  };
}
