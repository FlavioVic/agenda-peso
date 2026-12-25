import type { Minutes } from "@/application/contracts";
import { StillLight } from "@/features/stage";
import styles from "./desk.module.css";

/** A mesa de marcar no alto da página, na luz da hora da consulta. O texto fica na pedra, e a folha, em cima da agenda. */
export function Desk({ minutes }: { minutes: Minutes }) {
  return (
    <div className={styles.desk} aria-hidden="true">
      <StillLight minutes={minutes} className={styles.light ?? ""} />
    </div>
  );
}
