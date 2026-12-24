import type { ReactNode } from "react";
import type { IntakeReport } from "@/application/contracts";
import { patient as patientWords } from "@/content/patients";
import { visit as words } from "@/content/visit";
import { classes } from "@/features/ui/classes";
import styles from "./report.module.css";

interface AlertsProps {
  report: IntakeReport;
  /** A anamnese é de outra consulta: o dia dela vai junto do título. */
  from: string | null;
}

/** Vem antes de tudo, e o grave antes do resto. */
export function Alerts({ report, from }: AlertsProps) {
  const { alerts, changes } = report;
  return (
    <>
      <Block title={words.report.alerts} aside={from}>
        {alerts.length === 0 ? (
          <p className={styles.soft}>{words.report.noAlerts}</p>
        ) : (
          <ul className={styles.alerts}>
            {alerts.map(({ id, severity, title, detail }) => (
              <li key={id} className={severity === "critical" ? styles.critical : styles.watch}>
                <p className={styles.alert}>{title}</p>
                <p className={styles.soft}>{detail}</p>
              </li>
            ))}
          </ul>
        )}
      </Block>
      {changes.length > 0 && (
        <Block title={words.report.changes}>
          <ul className={styles.plain}>
            {changes.map((change) => (
              <li key={change.fieldId}>{patientWords.changes.line(change)}</li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

/** Objetivo e recado, saúde, números, rotina, dia comum e o que perguntar: a mesma ordem do PDF (D79). */
export function Answers({ report }: { report: IntakeReport }) {
  const { sections, figures, topics } = report;
  const raised = topics.filter((topic) => topic.raised);
  const before = sections.filter(({ id }) => id === "goal" || id === "health");
  const after = sections.filter(({ id }) => id === "routine" || id === "day");
  return (
    <>
      {before.map((section) => (
        <Section key={section.id} section={section} />
      ))}
      {figures.length > 0 && (
        <Block title={words.report.figures}>
          <dl className={styles.rows}>
            {figures.map(({ id, label, value, note }) => (
              <Row key={id} label={label} value={value} note={note} />
            ))}
          </dl>
        </Block>
      )}
      {after.map((section) => (
        <Section key={section.id} section={section} />
      ))}
      {raised.length > 0 && (
        <Block title={words.report.topics}>
          <ul className={styles.plain}>
            {raised.map(({ id, text }) => (
              <li key={id}>{text}</li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

function Section({ section }: { section: IntakeReport["sections"][number] }) {
  const { title, rows, unanswered } = section;
  if (rows.length === 0 && unanswered.length === 0) return null;
  return (
    <Block title={title}>
      <dl className={styles.rows}>
        {rows.map(({ fieldId, label, value }) => (
          <Row key={fieldId} label={label} value={value} />
        ))}
      </dl>
      {unanswered.length > 0 && <p className={styles.soft}>{words.report.unanswered(unanswered)}</p>}
    </Block>
  );
}

function Row({ label, value, note }: { label: string; value: string | null; note?: string | null }) {
  return (
    <div className={styles.row}>
      <dt>{label}</dt>
      <dd className={classes(value === null && styles.missing)}>
        {value ?? words.report.notAnswered}
        {note && <span className={styles.soft}> {note}</span>}
      </dd>
    </div>
  );
}

interface BlockProps {
  title: string;
  aside?: string | null;
  children: ReactNode;
}

/** Um assunto: o nome dele ao lado quando há largura, em cima quando não há. */
export function Block({ title, aside, children }: BlockProps) {
  return (
    <section className={styles.block}>
      <h2 className={styles.title}>
        {title}
        {aside && <span className={styles.aside}>{aside}</span>}
      </h2>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
