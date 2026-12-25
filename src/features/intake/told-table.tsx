import { useId } from "react";
import type { Answers } from "@/application/contracts";
import { intake } from "@/content/intake";
import type { IntakeContext } from "@/domain/intake/types";
import type { QuestionScreen } from "./flow";
import type { Meal } from "./scenes";
import { tellAll, type Telling } from "./told";
import styles from "./told-table.module.css";

interface ToldTableProps {
  answers: Answers;
  context: IntakeContext;
  onOpen: (screen: QuestionScreen, meal?: Meal) => void;
}

/** Até aqui cabe em meia largura sem virar uma coluna de palavras soltas. */
const SHORT = 38;

const isShort = ({ screen, text, more }: Telling) =>
  screen !== "message" && text.length <= SHORT && (more?.length ?? 0) <= 1.5 * SHORT;

/** As curtas vão de duas em duas, uma ao lado da outra. A que não acha par fica com a linha. */
function inPairs(tellings: Telling[]): Telling[][] {
  const [first, ...rest] = tellings;
  if (!first) return [];
  const pair = isShort(first) ? rest.find(isShort) : undefined;
  return [pair ? [first, pair] : [first], ...inPairs(rest.filter((telling) => telling !== pair))];
}

const classOf = ({ screen }: Telling, { length }: Telling[]) =>
  screen === "message" ? styles.note : length === 1 ? styles.wide : undefined;

/** O que a pessoa contou, espalhado como numa mesa: o objetivo grande, o dia em quatro lugares, o resto onde couber. */
export function ToldTable({ answers, context, onOpen }: ToldTableProps) {
  const { told, meals, left } = tellAll(answers, context);
  const leftId = useId();
  const [first, ...others] = told;
  if (!first) return null;
  const place = ({ screen, subject, text, more }: Telling) => (
    <button type="button" className={styles.told} onClick={() => onOpen(screen)}>
      <span className={styles.subject}>{subject}</span>
      <span className={styles.text}>{text}</span>
      {more && <span className={styles.more}>{more}</span>}
    </button>
  );
  return (
    <div className={styles.table}>
      <div className={styles.first}>{place(first)}</div>
      {meals.length > 0 && (
        <ul className={styles.day} aria-label={intake.review.subjects.day}>
          {meals.map(({ meal, subject, text }) => (
            <li key={meal}>
              <button type="button" className={styles.told} onClick={() => onOpen("day", meal)}>
                <span className={styles.subject}>{subject}</span>
                <span className={text ? styles.text : styles.blank}>{text ?? intake.review.leftForVisit}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul className={styles.others}>
        {inPairs(others).flatMap((pair) =>
          pair.map((telling) => (
            <li key={telling.screen} className={classOf(telling, pair)}>
              {place(telling)}
            </li>
          )),
        )}
      </ul>
      {left.length > 0 && (
        <div className={styles.left}>
          <p id={leftId}>{intake.review.leftForVisit}</p>
          <ul aria-labelledby={leftId}>
            {left.map(({ screen, subject }) => (
              <li key={screen}>
                <button type="button" className={styles.told} onClick={() => onOpen(screen)}>
                  <span className={styles.blank}>{subject}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
