"use client";

import { useRef, type ReactNode } from "react";
import { classes } from "./classes";
import styles from "./pick.module.css";
import { lightFromTouch } from "./thread";
import thread from "./thread.module.css";
import { useEarly } from "./use-early";

interface PickProps {
  type: "radio" | "checkbox";
  /** Do grupo inteiro. É ele que faz as setas andarem. */
  name: string;
  value: string | number;
  isChosen: boolean;
  onChoose: () => void;
  isOff?: boolean | undefined;
  /** Só para `checkbox`: no `radio`, quem está errado é o grupo. */
  hasProblem?: boolean;
  /** Quando o que se lê é curto demais para quem só ouve. */
  spoken?: string | undefined;
  className?: string | undefined;
  wordClassName?: string | undefined;
  children: ReactNode;
}

/** A palavra que se escolhe: `input` de verdade por cima, fio embaixo. Respostas, dias e horas são feitos dela. */
export function Pick(props: PickProps) {
  const { type, name, value, isChosen, onChoose, isOff, hasProblem, spoken, className, wordClassName, children } =
    props;
  const input = useRef<HTMLInputElement>(null);
  useEarly(input, ({ checked }) => {
    // No `radio`, quem perdeu a vez não diz nada: quem ganhou já disse.
    if (checked !== isChosen && (checked || type === "checkbox")) onChoose();
  });
  return (
    <label className={classes(styles.target, className)} onPointerDown={lightFromTouch}>
      <input
        ref={input}
        className={styles.input}
        type={type}
        name={name}
        value={value}
        checked={isChosen}
        disabled={isOff}
        aria-label={spoken}
        aria-invalid={hasProblem || undefined}
        onChange={onChoose}
      />
      <span
        className={classes(styles.word, thread.thread, wordClassName)}
        data-thread
        aria-hidden={spoken ? true : undefined}
      >
        {children}
      </span>
    </label>
  );
}

/** O lugar de uma palavra que ainda não chegou: só o fio, na mesma altura. */
export function EmptyPick({
  className,
  wordClassName,
  children,
}: Omit<PickProps, Exclude<keyof PickProps, "className" | "wordClassName" | "children">>) {
  return (
    <span className={classes(styles.target, className)} aria-hidden="true">
      <span className={classes(styles.word, styles.empty, thread.thread, wordClassName)}>{children}</span>
    </span>
  );
}
