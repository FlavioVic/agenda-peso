import type { PatientAppointment } from "@/application/contracts";
import { appointment as words } from "@/content/appointment";
import { booking } from "@/content/booking";
import { intake } from "@/content/intake";
import { Button, Days, Hours, Notice } from "@/features/ui";
import { byPeriod, strip } from "@/features/ui/open-times";
import styles from "./appointment.module.css";
import { startsOn } from "./choice";
import { momentOf } from "./moment";
import { said, type ScreenView } from "./screen-view";
import { Talk } from "./talk";
import type { Reschedule } from "./use-reschedule";
import { Facts, When } from "./visit-view";

const { reschedule: text, cancelledByPractice } = words;
const { time } = booking;

/** De onde a consulta sai fica escrito em cima; para onde vai, no botão. Entre os dois, o sol anda. */
export function rescheduleView(reschedule: Reschedule): ScreenView {
  const { appointment, days, choice, lost, canMove } = reschedule;
  const { day, start } = choice;
  const isCancelled = appointment.status === "cancelled";
  const view = {
    title: text.title,
    hint: isCancelled ? cancelledByPractice.was(appointment) : text.from(appointment),
    onSubmit: () => void reschedule.move(),
    ...said(reschedule.status),
  };
  const keep = (
    <Button look="text" onClick={reschedule.keep}>
      {isCancelled ? intake.back : text.keep}
    </Button>
  );
  if (!canMove || days.length === 0)
    return {
      ...view,
      children: (
        <div className={styles.pick}>
          <Notice>{canMove ? text.empty : text.errors.too_late}</Notice>
          <div>{keep}</div>
        </div>
      ),
      action: <Talk look="main" phone={appointment.practicePhone} message={words.changeMessage(appointment)} />,
    };

  const hours = byPeriod(startsOn(days, day));
  return {
    ...view,
    children: (
      <div className={styles.pick}>
        <Days
          legend={time.groups.days}
          days={strip(days)}
          value={day}
          onChange={reschedule.pickDay}
          nameOf={(option) => (option.isFree ? time.day(option.day) : time.dayWithoutTimes(option.day))}
          earlier={time.earlierDays}
          later={time.laterDays}
        />
        <div className={hours.length > 1 ? `${styles.hours} ${styles.many}` : styles.hours}>
          <Hours
            legend={time.groups.times}
            groups={hours}
            value={start}
            taken={lost.filter((slot) => slot.day === day).map((slot) => slot.start)}
            problem={reschedule.hoursProblem}
            onChange={reschedule.pickStart}
          />
        </div>
        <div>{keep}</div>
      </div>
    ),
    action: (
      <div className={start === null ? styles.early : styles.ready}>
        <Button wide type="submit" disabled={start === null} waiting={reschedule.isMoving ? text.submitting : null}>
          {day === null || start === null ? time.pickTime : text.submit({ day, start })}
        </Button>
      </div>
    ),
  };
}

/** A hora nova no lugar da pergunta. As linhas são as de "Sua consulta", que chega em seguida sem nada pular. */
export function movedView(appointment: PatientAppointment, now: string): ScreenView {
  const moment = momentOf(appointment, now);
  if (moment.name !== "coming") return { title: <When {...appointment} /> };
  return {
    title: <When {...appointment} />,
    hint: `${words.startsIn(moment)}. ${words.withWhom(appointment.professionalName)}.`,
    children: (
      <div className={`${styles.visit} ${styles.settling}`}>
        <Facts appointment={appointment} moment={moment} />
      </div>
    ),
    status: text.done(appointment),
  };
}
