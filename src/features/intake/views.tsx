import type { ComponentProps } from "react";
import type { IntakeState, PatientAppointment } from "@/application/contracts";
import { consent as consentWords, consentFootnote, fullConsent, shortConsent } from "@/content/consent";
import { intake as words, intakeScreens } from "@/content/intake";
import { screensFor, visibleQuestions } from "@/domain/intake/screens";
import { firstName } from "@/domain/patient/name";
import { Button, Disclosure, Notice, Row, Rows, type Screen } from "@/features/ui";
import { questionAt } from "./flow";
import styles from "./intake.module.css";
import { spokenScreen } from "./spoken";
import type { Intake } from "./use-intake";

/**
 * `onSubmit` em todas: sem ele a coluna deixa de ser um formulário, é montada de novo, e a troca de texto se perde.
 */
export type ScreenView = Omit<ComponentProps<typeof Screen>, "id" | "onSubmit"> & { onSubmit: () => void };

interface ViewOptions {
  intake: Intake;
  appointment: PatientAppointment;
}

export const noticeOf = ({ moment }: Intake) => moment.notice && <Notice tone="alert">{moment.notice}</Notice>;

export function consentView({ intake, appointment }: ViewOptions, responsible: IntakeState["responsible"]): ScreenView {
  const isAccepting = intake.waiting === "consent";
  return {
    title: consentWords.title,
    hint: consentWords.forWhom(appointment),
    children: (
      <div className={styles.reading}>
        {noticeOf(intake)}
        {shortConsent(responsible).map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
        <Disclosure open={consentWords.readAll} close={consentWords.readLess}>
          <div className={styles.full}>
            {fullConsent(responsible).map(({ title, body }) => (
              <p key={title}>
                <strong>{title}</strong> {body}
              </p>
            ))}
            <p>{consentFootnote}</p>
          </div>
        </Disclosure>
      </div>
    ),
    onSubmit: () => void intake.accept(),
    leave: (
      <Button look="text" disabled={isAccepting} onClick={intake.exit}>
        {consentWords.decline}
      </Button>
    ),
    action: (
      <Button type="submit" wide waiting={isAccepting ? consentWords.accepting : null}>
        {consentWords.accept}
      </Button>
    ),
  };
}

export function doneView({ intake, appointment }: ViewOptions): ScreenView {
  return {
    title: words.done.title(firstName(appointment.professionalName)),
    hint: words.done.when(appointment),
    children: (
      <Button look="quiet" onClick={() => intake.open({ view: "review" })}>
        {words.done.review}
      </Button>
    ),
    onSubmit: intake.exit,
    action: (
      <Button type="submit" wide>
        {words.done.seeAppointment}
      </Button>
    ),
  };
}

/** Tudo o que a pessoa contou, uma pergunta por linha. Tocar abre a pergunta e volta para cá. */
export function reviewView({ intake }: ViewOptions): ScreenView {
  const { answers, context, hasChanges, waiting } = intake;
  return {
    title: words.review.title,
    hint: words.review.editable,
    children: (
      <>
        {noticeOf(intake)}
        <Rows label={words.review.title}>
          {screensFor(context).map(({ id }) => {
            if (id === "consent") return null;
            const said = spokenScreen(visibleQuestions(id, answers, context), answers);
            return (
              <Row
                key={id}
                title={intakeScreens[id].title}
                detail={<span className={said ? styles.said : undefined}>{said ?? words.review.leftForVisit}</span>}
                onPress={() => intake.open(questionAt(id, 1, true))}
              />
            );
          })}
        </Rows>
      </>
    ),
    onSubmit: () => (hasChanges ? void intake.send() : intake.exit()),
    action: (
      <Button type="submit" wide waiting={waiting === "send" ? words.sending : null}>
        {hasChanges ? words.review.send : words.review.unchanged}
      </Button>
    ),
  };
}
