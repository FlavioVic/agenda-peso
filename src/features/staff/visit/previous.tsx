import type { MeasuredValue, PreviousVisit } from "@/application/contracts";
import { visit as words } from "@/content/visit";
import { MEASURES } from "@/domain/patient/measures";
import { Block } from "./report";
import styles from "./visit.module.css";

/** O que ficou da última vez, à mão: no retorno é por aqui que a conversa começa. */
export function Previous({ previous }: { previous: PreviousVisit }) {
  const { day, note, measures } = previous;
  return (
    <Block title={words.previous.heading(day)}>
      <p className={note ? styles.note : styles.soft}>{note ?? words.previous.noNote}</p>
      {measures.length > 0 && <p className={styles.soft}>{measures.map(spoken).join(", ")}</p>}
    </Block>
  );
}

/** "Peso 88,9 kg" */
function spoken({ measureId, value }: MeasuredValue) {
  const measure = MEASURES.find(({ id }) => id === measureId);
  const number = String(value).replace(".", ",");
  return measure ? `${measure.label} ${number} ${measure.unit}` : number;
}
