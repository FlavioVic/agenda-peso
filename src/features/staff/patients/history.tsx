import { appointment as appointmentWords } from "@/content/appointment";
import { capitalize, dateOf } from "@/content/format";
import { patient as words } from "@/content/patients";
import { statusNames } from "@/content/today";
import { lowerFirst } from "@/domain/intake/display";
import { slotAt } from "@/domain/scheduling/time";
import type { PatientView, PatientVisit } from "@/application/contracts";
import { Link, paths } from "@/features/shell";
import { Section } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import styles from "./history.module.css";
import { measureText } from "@/domain/patient/measure-text";
import { pastYears, type PastDay } from "./past-days";

/** O que já aconteceu, do mais novo para o mais velho: a consulta, o que ficou escrito e o que se mediu. */
export function History({ visits, measures }: Pick<PatientView, "visits" | "measures">) {
  const years = pastYears({ visits, measures });
  return (
    <Section title={words.history.heading}>
      {years.length === 0 && <p className={styles.nothing}>{words.history.empty}</p>}
      {years.map(({ year, days }) => (
        <div key={year} className={styles.block}>
          <h3 className={styles.year}>{year}</h3>
          <ol>
            {days.map((item) => (
              <DayLine key={item.key} item={item} />
            ))}
          </ol>
        </div>
      ))}
    </Section>
  );
}

function DayLine({ item: { day, visit, measures } }: { item: PastDay }) {
  const status = visit?.appointment.status;
  const didNotHappen = status === "cancelled" || status === "no_show";
  return (
    <li className={classes(styles.day, visit && styles.touchable, didNotHappen && styles.faded)}>
      <div className={styles.top}>
        <h4 className={styles.date}>
          {visit ? <Link to={paths.visit(visit.appointment.id)}>{dateOf(day)}</Link> : dateOf(day)}
        </h4>
        {visit && (
          <span className={styles.kind}>{appointmentWords.type(visit.appointment.kind, visit.appointment.mode)}</span>
        )}
        {/* Ter vindo é o normal, e não se repete em cada linha. */}
        {didNotHappen && <span className={styles.status}>{statusNames[status]}</span>}
      </div>
      {visit?.note && <p className={styles.note}>{visit.note}</p>}
      {visit && visit.agreement.length > 0 && (
        <div className={styles.small}>
          <p>{words.history.agreed}</p>
          <ul className={styles.agreed}>
            {visit.agreement.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {measures.length > 0 && (
        <p className={styles.small}>
          {capitalize(measures.map((each) => `${lowerFirst(each.label)} ${measureText(each.value, each)}`).join(", "))}
        </p>
      )}
      {visit && !didNotHappen && <Answers visit={visit} />}
    </li>
  );
}

/** No retorno, não ter respostas é o normal, e não se diz. */
function Answers({ visit: { appointment, intakes } }: { visit: PatientVisit }) {
  if (intakes.length === 0) {
    return appointment.kind === "first" ? <p className={styles.small}>{words.history.noAnswers}</p> : null;
  }
  return (
    <ul className={styles.small}>
      {intakes.map(({ version, submittedAt }) => (
        <li key={version}>{words.history.answers(version, slotAt(submittedAt).day)}</li>
      ))}
    </ul>
  );
}
