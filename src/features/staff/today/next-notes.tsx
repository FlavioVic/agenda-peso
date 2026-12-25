"use client";

import type { NextVisit } from "@/application/contracts";
import { today as words } from "@/content/today";
import { visit as visitWords } from "@/content/visit";
import { paths, useNavigation } from "@/features/shell";
import { SendMessage } from "@/features/staff/shell";
import { ButtonLink } from "@/features/ui";
import type { Moment } from "./moment";
import styles from "./next-notes.module.css";

/** O que saber antes de chamar. Quando a consulta começa, some tudo e fica a porta para ela. */
export function NextNotes({ next, moment }: { next: NextVisit | null; moment: Moment }) {
  if (!next) return null;
  const { appointment } = next;
  const isAhead = moment.name === "ahead";
  return (
    <section className={styles.notes} aria-label={isAhead ? words.next.alerts : undefined}>
      {isAhead && (
        <>
          <Alerts next={next} />
          {next.lastNote && (
            <div className={styles.last}>
              <h2 className={styles.label}>{words.next.lastNote}</h2>
              <p className={styles.note}>{next.lastNote}</p>
            </div>
          )}
        </>
      )}
      <ButtonLink to={paths.visit(appointment.id)} wide>
        {words.next.open}
      </ButtonLink>
    </section>
  );
}

function Alerts({ next }: { next: NextVisit }) {
  const navigation = useNavigation();
  const { appointment, alerts, alertCount, alertsFrom } = next;
  const wasRead = appointment.intake === "sent" || alertsFrom !== null;
  if (!wasRead) {
    // No retorno as respostas são opcionais: dizer que faltam seria cobrar.
    if (appointment.kind === "return") return null;
    return (
      <div>
        <p className={styles.none}>{visitWords.report.missing[appointment.intake]}</p>
        <SendMessage
          key={appointment.id}
          appointmentId={appointment.id}
          kind="link"
          label={words.next.askAnswers}
          onSent={navigation.refresh}
        />
      </div>
    );
  }
  if (alerts.length === 0) return <p className={styles.none}>{words.next.noAlerts}</p>;
  const hidden = alertCount - alerts.length;
  return (
    <div>
      <h2 className={styles.label}>
        {words.next.alerts}
        {alertsFrom && <span>, {words.next.alertsFrom(alertsFrom)}</span>}
      </h2>
      <ul className={styles.alerts}>
        {alerts.map(({ id, severity, title, detail }) => (
          <li key={id} className={severity === "critical" ? styles.critical : styles.watch}>
            <p className={styles.title}>{title}</p>
            <p className={styles.detail}>{detail}</p>
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className={styles.more}>{words.next.moreAlerts(hidden)}</p>}
    </div>
  );
}
