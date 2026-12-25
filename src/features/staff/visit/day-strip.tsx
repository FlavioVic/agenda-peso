import type { IntakeReport } from "@/application/contracts";
import { visit as words } from "@/content/visit";
import { classes } from "@/features/ui/classes";
import { Block } from "./report";
import styles from "./day-strip.module.css";

/** Um dia comum na horizontal. O fio em cima é a luz daquela hora na mesa: dourada, branca, âmbar e a do abajur. */
export function DayStrip({ report }: { report: IntakeReport }) {
  const day = report.sections.find(({ id }) => id === "day");
  if (!day || (day.rows.length === 0 && day.unanswered.length === 0)) return null;
  return (
    <Block title={day.title}>
      {day.rows.length > 0 && (
        // No celular corre para o lado: quem usa teclado precisa parar aqui para correr junto.
        <div className={styles.along} tabIndex={0} role="group" aria-label={day.title}>
          <dl className={styles.strip}>
            {day.rows.map(({ fieldId, label, value }) => (
              <div key={fieldId} className={classes(styles.moment, styles[fieldId])}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {day.unanswered.length > 0 && <p className={styles.missing}>{words.report.unanswered(day.unanswered)}</p>}
    </Block>
  );
}
