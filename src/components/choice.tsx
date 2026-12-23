import type { ComponentProps, CSSProperties, ReactNode } from "react";
import styles from "./choice.module.css";

interface Props extends ComponentProps<"input"> {
  type: "radio" | "checkbox";
  /** Posição na lista: as opções entram em cascata. */
  order: number;
  /** "chip" cabe melhor em listas longas, em que se marcam várias. */
  look?: "row" | "chip";
  children: ReactNode;
}

/** Opção de uma lista. Na linha, a escolhida fica em negrito, com um ✓ que se desenha; no chip, inverte as cores. */
export function Choice({ order, look = "row", children, ...input }: Props) {
  return (
    <label className={look === "chip" ? styles.chip : styles.choice} style={{ "--order": order } as CSSProperties}>
      <input {...input} />
      <span>{children}</span>
      {look === "row" && (
        <svg viewBox="0 0 20 16" width="18" height="14" aria-hidden="true">
          <path d="M2 8.5 7.5 14 18 2" pathLength="1" />
        </svg>
      )}
    </label>
  );
}
