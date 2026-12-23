import type { ComponentProps, CSSProperties, ReactNode } from "react";
import styles from "./choice.module.css";

interface Props extends ComponentProps<"input"> {
  type: "radio" | "checkbox";
  /** Posição na lista: as opções entram em cascata. */
  order: number;
  children: ReactNode;
}

/** Linha de uma lista de opções. A escolhida fica em negrito, com um ✓ que se desenha. */
export function Choice({ order, children, ...input }: Props) {
  return (
    <label className={styles.choice} style={{ "--order": order } as CSSProperties}>
      <input {...input} />
      <span>{children}</span>
      <svg viewBox="0 0 20 16" width="18" height="14" aria-hidden="true">
        <path d="M2 8.5 7.5 14 18 2" pathLength="1" />
      </svg>
    </label>
  );
}
