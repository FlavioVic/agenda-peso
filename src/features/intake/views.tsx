import type { ComponentProps } from "react";
import type { IntakeState, PatientAppointment } from "@/application/contracts";
import { consent as consentWords, consentFootnote, fullConsent } from "@/content/consent";
import { intake as words } from "@/content/intake";
import { firstName } from "@/domain/patient/name";
import { Button, HomeLink, Disclosure, Notice, type Screen } from "@/features/ui";
import styles from "./intake.module.css";
import type { Intake } from "./use-intake";

/**
 * `onSubmit` em todas: sem ele a coluna deixa de ser um formulário, é montada de novo, e a troca de texto se perde.
 */
export type ScreenView = Omit<ComponentProps<typeof Screen>, "id" | "onSubmit"> & { onSubmit: () => void };

export interface ViewOptions {
  intake: Intake;
  appointment: PatientAppointment;
}

export const noticeOf = ({ moment }: Intake) => moment.notice && <Notice tone="alert">{moment.notice}</Notice>;

const ADULT = "consent-adult";

export function consentView({ intake, appointment }: ViewOptions, responsible: IntakeState["responsible"]): ScreenView {
  const brief = words.consent;
  const isAccepting = intake.waiting === "consent";
  return {
    title: consentWords.title,
    hint: consentWords.forWhom(appointment),
    children: (
      <div className={styles.reading}>
        {noticeOf(intake)}
        <div className={styles.brief}>
          <p>
            {brief.reader} <strong>{responsible.professionalName}</strong>, {responsible.professionalCrn},{" "}
            {brief.purpose}
          </p>
          <p>
            {brief.kept} <strong>{brief.howLong}</strong> {brief.otherwise}
          </p>
          <p>
            <strong>{brief.optional}</strong> {brief.booked}
          </p>
        </div>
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
    status: <span id={ADULT}>{brief.adult}</span>,
    onSubmit: () => void intake.accept(),
    leave: (
      <Button look="text" disabled={isAccepting} onClick={intake.exit}>
        {consentWords.decline}
      </Button>
    ),
    action: (
      // Quem ouve só o botão também precisa saber o que está declarando.
      <Button type="submit" wide aria-describedby={ADULT} waiting={isAccepting ? consentWords.accepting : null}>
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
    exit: <HomeLink />,
    action: (
      <Button type="submit" wide>
        {words.done.seeAppointment}
      </Button>
    ),
  };
}
