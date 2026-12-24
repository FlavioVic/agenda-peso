import type { ReactNode } from "react";
import styles from "./beside.module.css";

/** Dois grupos na mesma linha, um em cada ponta. Sem espaço, o segundo desce. */
export const Beside = ({ children }: { children: ReactNode }) => <div className={styles.beside}>{children}</div>;

/** Empilha com o respiro da casa. */
export const Stack = ({ children, gap = "wide" }: { children: ReactNode; gap?: "wide" | "tight" }) => (
  <div className={gap === "wide" ? styles.wide : styles.tight}>{children}</div>
);
