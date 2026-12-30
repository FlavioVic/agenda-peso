import type { ReactNode } from "react";
import type { IntakeReport, IntakeSummary } from "@/application/contracts";
import { consent } from "@/content/consent";
import { patient as patientWords } from "@/content/patients";
import { visit as words } from "@/content/visit";
import { joinDetails } from "@/domain/intake/join-details";
import { classes } from "@/features/ui/classes";
import { splitCalm } from "./calm";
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

/** O que a IA juntou das respostas. O título diz de quem é o texto. */
export function Summary({ summary }: { summary: IntakeSummary }) {
  return (
    <Block title={words.summary.title}>
      <p>{summary.overview}</p>
      <p className={styles.soft}>{words.summary.check}</p>
      <SummaryList title={words.summary.points} lines={summary.points} />
      <SummaryList title={words.summary.questions} lines={summary.questions} />
    </Block>
  );
}

function SummaryList({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <div className={styles.told}>
      <h3 className={styles.title}>{title}</h3>
      <ul className={styles.plain}>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

type ReportSection = IntakeReport["sections"][number];

const sectionOf = ({ sections }: IntakeReport, wanted: ReportSection["id"]) => sections.find(({ id }) => id === wanted);

/** O objetivo e, em letra de quem fala, o recado: é a voz da pessoa, e a letra diz isso. */
export function Wanted({ report, aside = null }: { report: IntakeReport; aside?: string | null }) {
  const goal = sectionOf(report, "goal");
  if (!goal || (goal.rows.length === 0 && goal.unanswered.length === 0)) return null;
  const message = goal.rows.find(({ fieldId }) => fieldId === "message");
  const goals = goal.rows.filter((row) => row !== message);
  return (
    <Block title={goal.title} aside={aside}>
      {goals.map(({ fieldId, value }) => (
        <p key={fieldId}>{value}</p>
      ))}
      {message && <p className={styles.message}>{message.value}</p>}
      {goal.unanswered.length > 0 && <p className={styles.soft}>{words.report.unanswered(goal.unanswered)}</p>}
    </Block>
  );
}

interface ConsultedProps {
  report: IntakeReport;
  /** Respostas de outra consulta: no celular, só a saúde fica aberta. */
  isOld?: boolean;
}

/** Saúde, rotina, números e o que perguntar, lado a lado. O PDF, que se lê de uma vez, segue a ordem dele (D79). */
export function Consulted({ report, isOld = false }: ConsultedProps) {
  const { figures, topics } = report;
  const raised = topics.filter((topic) => topic.raised);
  const health = sectionOf(report, "health");
  const routine = sectionOf(report, "routine");
  const rest = (
    <div className={styles.rest}>
      {routine && <Section section={routine} />}
      {figures.length > 0 && (
        <Block title={words.report.figures}>
          <dl className={styles.figures}>
            {figures.map(({ id, label, value, note }) => (
              <Row key={id} label={label} value={value} note={note} />
            ))}
          </dl>
        </Block>
      )}
      {raised.length > 0 && (
        <Block title={words.report.topics}>
          <ul className={styles.plain}>
            {raised.map(({ id, text }) => (
              <li key={id}>{text}</li>
            ))}
          </ul>
        </Block>
      )}
    </div>
  );
  return (
    <div className={styles.consulted}>
      {health && <Section section={health} />}
      {isOld ? (
        <details className={styles.old}>
          <summary>
            <span className={styles.more}>{consent.readAll}</span>
            <span className={styles.less}>{consent.readLess}</span>
          </summary>
          {rest}
        </details>
      ) : (
        rest
      )}
    </div>
  );
}

function Section({ section }: { section: ReportSection }) {
  const { title, rows, unanswered } = section;
  if (rows.length === 0 && unanswered.length === 0) return null;
  const { telling, calm } = splitCalm(joinDetails(rows));
  return (
    <Block title={title}>
      {telling.length > 0 && (
        <dl className={styles.rows}>
          {telling.map(({ fieldId, label, value }) => (
            <Row key={fieldId} label={label} value={value} />
          ))}
        </dl>
      )}
      {calm && <p className={styles.soft}>{calm}</p>}
      {unanswered.length > 0 && <p className={styles.soft}>{words.report.unanswered(unanswered)}</p>}
    </Block>
  );
}

interface RowProps {
  label: string;
  value: string | null;
  note?: string | null;
}

function Row({ label, value, note }: RowProps) {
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

/** Um assunto. O nome dele é pequeno de propósito: o que se procura é o que está escrito embaixo. */
export function Block({ title, aside, children }: BlockProps) {
  return (
    <section>
      <h2 className={styles.title}>
        {title}
        {aside && <span>, {aside}</span>}
      </h2>
      {children}
    </section>
  );
}
