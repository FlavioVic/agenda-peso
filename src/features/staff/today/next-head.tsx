import type { NextVisit, Slot } from "@/application/contracts";
import { appointment as appointmentWords } from "@/content/appointment";
import { capitalize, clock, nearDay } from "@/content/format";
import { ageText, today as words } from "@/content/today";
import { Title } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import type { Moment } from "./moment";
import styles from "./next-head.module.css";

interface NextHeadProps {
  next: NextVisit | null;
  moment: Moment;
  now: Slot;
  isClosed: boolean;
}

/** Acima disto o nome desce de corpo para caber em duas linhas. */
const LONG_NAME = 26;

/** Quem é, quando e para quê, escrito na pedra. */
export function NextHead({ next, moment, now, isClosed }: NextHeadProps) {
  return (
    <header className={styles.words}>
      {next && moment.name !== "nothing" ? (
        <Person next={next} moment={moment} now={now} />
      ) : (
        <div className={styles.long}>
          <Title screenId="today">{isClosed ? words.day.closed : words.day.nothingAhead}</Title>
        </div>
      )}
    </header>
  );
}

function Person({ next, moment, now }: { next: NextVisit; moment: Exclude<Moment, { name: "nothing" }>; now: Slot }) {
  const { patient, kind, mode, day, start } = next.appointment;
  const isAhead = moment.name === "ahead";
  const when =
    moment.name === "started"
      ? words.next.startsIn(-moment.minutes)
      : moment.minutes === null
        ? nearDay(day, now.day)
        : words.next.startsIn(moment.minutes);
  // Idade e objetivo são de saúde: somem quando a pessoa está do lado.
  const type = appointmentWords.type(kind, mode);
  const goal = isAhead ? next.goal : null;
  return (
    <>
      <div className={classes(styles.name, patient.name.length > LONG_NAME && styles.long)}>
        <Title screenId="today">
          <span className={styles.which}>{isAhead ? words.next.heading : words.next.now} </span>
          {patient.name}
        </Title>
      </div>
      <p className={styles.when}>
        <b>{clock(start)}</b> <span>{when}</span>
      </p>
      <p className={styles.type}>
        {isAhead && next.age !== null ? `${ageText(next.age)}. ${type}` : type}
        {goal && <span className={styles.goal}>{capitalize(goal)}</span>}
      </p>
    </>
  );
}
