"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./actions.module.css";

/** O que acabou de acontecer, no lugar do botão que sumiu: o foco vem para cá, e não para o alto da página. */
export function Done({ children, isFresh = true }: { children: ReactNode; isFresh?: boolean }) {
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isFresh) line.current?.focus({ preventScroll: true });
  }, [isFresh]);
  return (
    <div ref={line} role="status" tabIndex={-1} className={styles.done}>
      {children}
    </div>
  );
}
