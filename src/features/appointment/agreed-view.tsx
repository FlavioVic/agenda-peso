import type { PatientAppointment } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { paths } from "@/features/shell";
import { Button, ButtonLink } from "@/features/ui";
import styles from "./appointment.module.css";
import { said, type ScreenView } from "./screen-view";
import { Talk } from "./talk";
import type { Visit } from "./use-appointment";

/** O que a pessoa leva da consulta. Até digitar os 4 números, a página diz que existe, e não diz o quê. */
export function agreedView(
  { status, steps }: Visit,
  appointment: PatientAppointment,
  { items }: NonNullable<PatientAppointment["agreement"]>,
): ScreenView {
  return {
    title: words.agreed.title,
    hint: words.agreed.from(appointment.day),
    children: (
      <div className={styles.unlock}>
        {items && (
          <ul className={styles.agreed}>
            {items.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        )}
        <div className={styles.row}>
          {!items && (
            <ButtonLink look="text" to={paths.booking}>
              {words.agreed.bookAnother}
            </ButtonLink>
          )}
          <Talk phone={appointment.practicePhone} message={words.talkMessage(appointment)} />
        </div>
      </div>
    ),
    ...said(status),
    action: items ? (
      <ButtonLink wide to={paths.booking}>
        {words.agreed.bookAnother}
      </ButtonLink>
    ) : (
      <Button wide onClick={steps.openUnlock}>
        {words.agreed.open}
      </Button>
    ),
  };
}
