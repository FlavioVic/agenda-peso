import type { ReactNode } from "react";
import { Link, type Path } from "@/features/shell";
import styles from "./place.module.css";

/** Uma palavra da moldura que leva a um lugar. O fio de latão diz em qual se está. */
export function PlaceLink({ to, isCurrent, children }: { to: Path; isCurrent: boolean; children: ReactNode }) {
  return (
    <Link to={to} className={styles.place} aria-current={isCurrent ? "page" : undefined}>
      <span className={styles.word}>{children}</span>
    </Link>
  );
}

export function PlaceButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className={styles.place} onClick={onClick}>
      <span className={styles.word}>{children}</span>
    </button>
  );
}
