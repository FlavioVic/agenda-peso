"use client";

import type { ReactNode } from "react";
import { classes } from "./classes";
import styles from "./text-turn.module.css";
import { useTextTurn, type Direction } from "./use-text-turn";

export type { Direction };

interface TextTurnProps {
  id: string;
  direction?: Direction | undefined;
  children: ReactNode;
}

/** Troca o texto da tela junto com a mesa: o novo já está no lugar no primeiro quadro, e a luz passa por cima dele. */
export function TextTurn({ id, direction = "forward", children }: TextTurnProps) {
  const { leaving, isTurning, isQuick } = useTextTurn(id, children);
  return (
    <div className={styles.stack} data-direction={direction}>
      {leaving && (
        <div key={leaving.id} className={styles.leaving} aria-hidden="true" inert>
          {leaving.children}
        </div>
      )}
      <div key={id} className={classes(isTurning && (isQuick ? styles.quick : styles.entering))}>
        {children}
      </div>
    </div>
  );
}
