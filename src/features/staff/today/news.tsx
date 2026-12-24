import type { NewsItem } from "@/application/contracts";
import { today as words } from "@/content/today";
import { Link, paths } from "@/features/shell";
import styles from "./lists.module.css";

/** O que os pacientes mudaram desde o último dia de atendimento. */
export function News({ items }: { items: NewsItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className={styles.news} data-place="side" aria-labelledby="what-changed">
      <h2 id="what-changed" className={styles.heading}>
        {words.news.heading}
      </h2>
      <ul className={styles.list}>
        {items.map(({ id, change, appointment }) => (
          <li key={id} className={styles.item}>
            <Link to={paths.visit(appointment.id)} className={styles.person}>
              <span className={styles.name}>{appointment.patient.name}</span>{" "}
              <span className={styles.when}>{words.news.line(change, appointment)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
