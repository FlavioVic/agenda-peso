"use client";

import { useId, useRef } from "react";
import { classes } from "./classes";
import styles from "./switch.module.css";
import { useEarly } from "./use-early";

interface SwitchProps {
  label: string;
  hint?: string;
  isOn: boolean;
  onChange: (isOn: boolean) => void;
  isOff?: boolean;
  /** Ainda salvando: o peso para no meio do caminho até a resposta chegar. */
  isWaiting?: boolean;
}

/** Um peso de latão que corre no fio, como o cursor de uma balança. À direita e aceso, está ligado. */
export function Switch({ label, hint, isOn, onChange, isOff, isWaiting }: SwitchProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEarly(input, ({ checked }) => checked !== isOn && onChange(checked));
  return (
    <label className={styles.switch}>
      <span className={styles.words}>
        <span className={styles.label}>{label}</span>
        {hint && (
          <span id={`${id}-hint`} className={styles.hint}>
            {hint}
          </span>
        )}
      </span>
      <input
        ref={input}
        className={styles.input}
        type="checkbox"
        role="switch"
        checked={isOn}
        disabled={isOff}
        aria-describedby={hint ? `${id}-hint` : undefined}
        aria-busy={isWaiting || undefined}
        onChange={(event) => !isWaiting && onChange(event.target.checked)}
      />
      <span className={classes(styles.beam, isWaiting && styles.waiting)} aria-hidden="true">
        <span className={styles.weight} />
      </span>
    </label>
  );
}
