import { analyze } from "@/domain/intake/insights";
import { CONSULTATION_TOPICS } from "@/domain/intake/questions";
import { identity, keyFigures, plainText, reportSections, UNANSWERED } from "@/domain/intake/summary";
import type { Answers } from "@/domain/intake/types";
import { CopyButton } from "./copy-button";
import styles from "./intake-summary.module.css";

interface Props {
  name: string;
  answers: Answers;
  today: Date;
  pdfUrl: string;
}

export function IntakeSummary({ name, answers, today, pdfUrl }: Props) {
  const { alerts } = analyze(answers, today);
  return (
    <article className={styles.summary}>
      <header className="stack">
        <div>
          <h2>Anamnese</h2>
          <p>{identity(answers, today)}</p>
        </div>
        <dl className={styles.figures}>
          {keyFigures(answers, today).map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value || "–"}</dd>
            </div>
          ))}
        </dl>
        <div className="row">
          <a className="button primary" href={pdfUrl} download>
            Baixar PDF
          </a>
          <CopyButton text={plainText(name, answers, today)} />
        </div>
      </header>

      <div className={styles.columns}>
        <section>
          <h3>Atenção</h3>
          <ul className={styles.alerts}>
            {alerts.map((alert) => (
              <li key={alert.title}>
                <b>{alert.title}</b>
                {alert.detail}
              </li>
            ))}
          </ul>
          <p className="muted">
            {alerts.length === 0 && "Nenhuma regra automática disparou. Isso não descarta riscos. "}
            Avisos automáticos a partir do que a pessoa relatou. Não são diagnóstico.
          </p>
        </section>
        <section>
          <h3>Perguntar na consulta</h3>
          <ul className={styles.questions}>
            {CONSULTATION_TOPICS.map((topic) => (
              <li key={topic}>{topic}</li>
            ))}
          </ul>
        </section>
        {reportSections(answers).map(({ title, rows }) => (
          <section key={title}>
            <h3>{title}</h3>
            <dl className={styles.answers}>
              {rows.map(({ label, value }) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd className={value ? styles.multiline : "muted"}>{value || UNANSWERED}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </article>
  );
}
