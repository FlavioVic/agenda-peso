import type { ReactNode } from "react";
import type { IntakeReport } from "@/application/contracts";
import { patient as patientWords } from "@/content/patients";
import { visit as words } from "@/content/visit";
import { joinDetails } from "@/domain/intake/join-details";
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

/**
 * O que a pessoa quer e o que ela come vêm primeiro: é por aí que a conversa anda. Saúde e rotina, que se consultam,
 * ficam lado a lado embaixo. O PDF, que se lê de uma vez, segue a ordem dele (D79).
 */
export function Answers({ report }: { report: IntakeReport }) {
  const { sections, figures, topics } = report;
  const raised = topics.filter((topic) => topic.raised);
  const section = (wanted: ReportSection["id"], layout?: string) =>
    sections.filter(({ id }) => id === wanted).map((found) => <Section key={wanted} section={found} layout={layout} />);
  return (
    <>
      {section("goal")}
      {section("day", styles.across)}
      <div className={styles.pair}>
        {section("health")}
        {section("routine")}
      </div>
      {figures.length > 0 && (
        <Block title={words.report.figures}>
          <dl className={classes(styles.rows, styles.across)}>
            {figures.map(({ id, label, value, note }) => (
              <Row key={id} label={label} value={value} note={note} />
            ))}
          </dl>
        </Block>
      )}
      {raised.length > 0 && (
        <Block title={words.report.topics}>
          <ul className={classes(styles.plain, styles.topics)}>
            {raised.map(({ id, text }) => (
              <li key={id}>{text}</li>
            ))}
          </ul>
        </Block>
      )}
    </>
  );
}

type ReportSection = IntakeReport["sections"][number];

function Section({ section, layout }: { section: ReportSection; layout?: string | undefined }) {
  const { title, rows, unanswered } = section;
  if (rows.length === 0 && unanswered.length === 0) return null;
  return (
    <Block title={title}>
      <dl className={classes(styles.rows, layout)}>
        {joinDetails(rows).map(({ fieldId, label, value }) => (
          <Row key={fieldId} label={label} value={value} isLoud={fieldId === "message"} />
        ))}
      </dl>
      {unanswered.length > 0 && <p className={styles.soft}>{words.report.unanswered(unanswered)}</p>}
    </Block>
  );
}

interface RowProps {
  label: string;
  value: string | null;
  note?: string | null;
  /** O recado: é a voz da pessoa, e a letra diz isso. */
  isLoud?: boolean;
}

function Row({ label, value, note, isLoud }: RowProps) {
  return (
    <div className={classes(styles.row, isLoud && styles.loud)}>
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
