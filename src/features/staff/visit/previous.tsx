import type { MeasuredValue, PreviousVisit } from "@/application/contracts";
import { capitalize } from "@/content/format";
import { visit as words } from "@/content/visit";
import { lowerFirst } from "@/domain/intake/display";
import { MEASURES } from "@/domain/patient/measures";
import { Block } from "./report";
import styles from "./reading.module.css";

/** O que ficou da última vez, à mão: no retorno é por aqui que a conversa começa. */
export function Previous({ previous }: { previous: PreviousVisit }) {
  const { day, note, agreement, measures } = previous;
  return (
    <Block title={words.previous.heading(day)}>
      {agreement.length > 0 && (
        <div className={styles.agreed}>
          <h3 className={styles.soft}>{words.previous.agreed}</h3>
          <ul>
            {agreement.map((item, index) => (
              <li key={index}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      {(note || agreement.length === 0) && (
        <p className={note ? styles.note : styles.soft}>{note ?? words.previous.noNote}</p>
      )}
      {measures.length > 0 && <p className={styles.soft}>{capitalize(measures.map(spoken).join(", "))}</p>}
    </Block>
  );
}

/** "peso 88,9 kg" */
function spoken({ measureId, value }: MeasuredValue) {
  const measure = MEASURES.find(({ id }) => id === measureId);
  const number = String(value).replace(".", ",");
  return measure ? `${lowerFirst(measure.label)} ${number} ${measure.unit}` : number;
}
