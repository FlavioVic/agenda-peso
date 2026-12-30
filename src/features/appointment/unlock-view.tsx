import type { PatientAppointment } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { intake } from "@/content/intake";
import { Button, DigitsField } from "@/features/ui";
import styles from "./appointment.module.css";
import { said, type ScreenView } from "./screen-view";
import { Talk } from "./talk";
import type { Visit } from "./use-appointment";

const LENGTH = 4;
const { unlock: text } = words;

/** Antes do que ficou combinado, e antes de trocar o link: sem isto, quem o recebeu por engano poderia pôr o dono para fora. */
export function unlockView(visit: Visit, appointment: PatientAppointment): ScreenView {
  const { practicePhone, day, start, agreement } = appointment;
  const { digits, refusal, waiting, status, steps } = visit;
  const message = words.talkMessage({ day, start });
  return {
    title: agreement ? words.agreed.unlock : text.title,
    hasField: true,
    onSubmit: () => digits.length === LENGTH && void visit.unlock(),
    children: (
      <div className={styles.unlock}>
        <DigitsField
          label={text.digits}
          length={LENGTH}
          value={digits}
          problem={refusal?.text}
          onChange={visit.write}
        />
        <div className={styles.row}>
          <Button look="text" onClick={steps.back}>
            {intake.back}
          </Button>
          {!refusal?.isLocked && <Talk phone={practicePhone} message={message} />}
        </div>
      </div>
    ),
    ...said(status),
    action: refusal?.isLocked ? (
      <Talk look="main" phone={practicePhone} message={message} />
    ) : (
      <Button
        wide
        type="submit"
        disabled={digits.length < LENGTH}
        waiting={waiting === "unlock" ? text.submitting : null}
      >
        {agreement ? words.agreed.open : text.submit}
      </Button>
    ),
  };
}
