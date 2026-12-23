import { formatNumber, text } from "@/domain/intake/answers";
import { analyze, headline } from "@/domain/intake/insights";
import { frequencyRows, mealRows, plainText, summarySections } from "@/domain/intake/summary";
import type { Answers } from "@/domain/intake/types";
import { CopyButton } from "./copy-button";
import styles from "./intake-summary.module.css";

const FREQUENCY_GROUPS = [
  { title: "Base da alimentação", group: "staple", className: "" },
  { title: "Ultraprocessados e frituras", group: "ultraProcessed", className: styles.ultra },
] as const;

export function IntakeSummary({ answers, today, pdfUrl }: { answers: Answers; today: Date; pdfUrl: string }) {
  const insights = analyze(answers, today);
  const meals = mealRows(answers);
  const answeredMeals = meals.some((meal) => meal.eaten);
  const confidence = text(answers, "confidence");
  const show = (value: number | null, unit = "") => (value === null ? "–" : `${formatNumber(value)}${unit}`);
  const figures = [
    [show(insights.bmi?.value ?? null), insights.bmi ? `IMC, ${insights.bmi.label}` : "IMC não informado"],
    [show(insights.sleepHours, " h"), "de sono por noite"],
    [show(insights.waterLiters, " L"), "de água por dia"],
    [answeredMeals ? String(meals.filter((meal) => meal.eaten === "Fiz").length) : "–", "refeições na véspera"],
    [confidence ? `${confidence}/10` : "–", "confiança em mudar"],
  ];

  return (
    <article className={styles.summary}>
      <header className="stack">
        <div>
          <h2>Anamnese</h2>
          <p className={styles.lead}>{headline(answers, insights.age)}</p>
        </div>
        <dl className={styles.figures}>
          {figures.map(([value, label]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="row">
          <a className="button primary" href={pdfUrl} download>
            Baixar PDF
          </a>
          <CopyButton text={plainText(answers, today)} />
        </div>
      </header>

      <div className={styles.columns}>
        <section>
          <h3>Pontos de atenção</h3>
          <ul className={styles.alerts}>
            {insights.alerts.map((alert) => (
              <li key={alert.title}>
                <b>{alert.title}</b>
                {alert.detail}
              </li>
            ))}
          </ul>
          <p className="muted">
            {insights.alerts.length === 0 && "Nenhuma regra automática disparou. Isso não descarta riscos. "}
            Avisos automáticos a partir do que a pessoa relatou. Não são diagnóstico.
          </p>
        </section>
        <section>
          <h3>Para aprofundar na consulta</h3>
          <ul className={styles.questions}>
            {insights.questions.map((question) => (
              <li key={question}>{question}</li>
            ))}
          </ul>
        </section>
      </div>

      <div className={styles.columns}>
        <section>
          <h3>O dia anterior no prato</h3>
          {meals.map((meal) => (
            <div key={meal.label} className={styles.meal}>
              <time>{meal.time || "–"}</time>
              <div>
                <b>{meal.label}</b> <small>{meal.eaten === "Fiz" ? meal.place : meal.eaten ? "não fez" : "sem resposta"}</small>
                {meal.eaten === "Fiz" && <div className={styles.multiline}>{meal.food || "Sem detalhes"}</div>}
              </div>
            </div>
          ))}
        </section>
        <section className="stack">
          <h3>Em uma semana comum</h3>
          {FREQUENCY_GROUPS.map(({ title, group, className }) => (
            <div key={group} className={className}>
              <b>{title}</b>
              {frequencyRows(answers, group).map((row) => (
                <div key={row.label} className={styles.frequency}>
                  <span>{row.label}</span>
                  <i aria-hidden="true">
                    <u style={{ width: `${(row.level ?? 0) * 25}%` }} />
                  </i>
                  <small>{row.text}</small>
                </div>
              ))}
            </div>
          ))}
        </section>
      </div>

      <section>
        <h2>Todas as respostas</h2>
        <div className={styles.columns} style={{ marginTop: 22 }}>
          {summarySections(answers, today).map((section) => (
            <div key={section.title}>
              <h3>{section.title}</h3>
              <dl className={styles.answers}>
                {section.answered.map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd className={styles.multiline}>{row.value}</dd>
                  </div>
                ))}
              </dl>
              {section.unanswered.length > 0 && <p className="muted">Sem resposta: {section.unanswered.join(", ")}.</p>}
            </div>
          ))}
        </div>
      </section>
    </article>
  );
}
