"use client";

import { useRef, useState } from "react";
import { classes } from "./classes";
import styles from "./digits-field.module.css";
import { FieldShell, type FieldProps } from "./field";
import { useEarly } from "./use-early";

interface DigitsFieldProps extends FieldProps {
  value: string;
  onChange: (digits: string) => void;
  length: number;
  /** Avisa quando o último dígito entra. Não manda nada sozinho: quem decide é a tela. */
  onFull?: () => void;
  /** Código que chega por mensagem ou aplicativo, para o celular oferecer. */
  isOneTime?: boolean;
}

/** Quatro números do WhatsApp ou seis do aplicativo: um campo só por baixo, um fio por número por cima. */
export function DigitsField({ value, onChange, length, onFull, isOneTime = false, ...shell }: DigitsFieldProps) {
  const [isFocused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const write = (typed: string) => {
    const digits = typed.replace(/\D/g, "").slice(0, length);
    if (digits === value) return;
    onChange(digits);
    if (digits.length === length) onFull?.();
  };
  useEarly(input, (early) => write(early.value));
  const current = Math.min(value.length, length - 1);
  return (
    <FieldShell {...shell}>
      {(control) => (
        <div className={classes(styles.slots, shell.problem && styles.wrong, shell.isOff && styles.off)}>
          {Array.from({ length }, (_, index) => (
            <span
              key={index}
              className={classes(
                styles.slot,
                Boolean(value[index]) && styles.filled,
                isFocused && index === current && styles.current,
              )}
              aria-hidden="true"
            >
              {value[index]}
            </span>
          ))}
          <input
            {...control}
            ref={input}
            className={styles.input}
            type="text"
            inputMode="numeric"
            autoComplete={isOneTime ? "one-time-code" : "off"}
            value={value}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            // O cursor de verdade é invisível: fica sempre no fim, que é onde o fio aceso diz que ele está.
            onSelect={({ currentTarget }) => currentTarget.setSelectionRange(value.length, value.length)}
            onChange={(event) => write(event.target.value)}
          />
        </div>
      )}
    </FieldShell>
  );
}
