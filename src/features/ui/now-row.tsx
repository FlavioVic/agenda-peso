import styles from "./now-row.module.css";

/** Onde o dia está: um fio de latão que atravessa a lista, com a hora. */
export function NowRow({ label, time }: { label: string; time: string }) {
  return (
    <li className={styles.now} data-now>
      <span className={styles.time}>
        <span className={styles.unseen}>{label} </span>
        {time}
      </span>
    </li>
  );
}
