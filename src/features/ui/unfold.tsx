import type { ReactNode } from "react";
import styles from "./unfold.module.css";

/** Abre no lugar, empurrando o que vem embaixo. Fechado, some também do teclado e do leitor de tela. */
export function Unfold({ isOpen, id, children }: { isOpen: boolean; id?: string; children: ReactNode }) {
  return (
    <div id={id} className={styles.fold} data-open={isOpen || undefined} inert={!isOpen}>
      <div className={styles.inside}>{children}</div>
    </div>
  );
}
