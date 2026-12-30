"use client";

import { useRef } from "react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { classes } from "./classes";
import { FieldShell, type FieldProps } from "./field";
import styles from "./field.module.css";
import { lightFromTouch } from "./thread";
import { useEarly } from "./use-early";
import writing from "./writing.module.css";

type Native = Pick<
  ComponentPropsWithRef<"input">,
  | "autoCapitalize"
  | "autoComplete"
  | "enterKeyHint"
  | "inputMode"
  | "maxLength"
  | "name"
  | "onBlur"
  | "onFocus"
  | "required"
  | "spellCheck"
>;

export interface TextFieldProps extends FieldProps, Native {
  value: string;
  onChange: (value: string) => void;
  /** Aparece apagado no campo vazio. É exemplo, nunca instrução: some quando a pessoa escreve. */
  example?: string | undefined;
  type?: "text" | "password" | "email" | "url";
  /** Depois do que foi escrito: "kg". */
  unit?: string | undefined;
  /** Um toque que mora na linha: "Nada", "Mostrar". */
  aside?: ReactNode;
}

/** Uma linha de escrever. */
export function TextField(props: TextFieldProps) {
  const { value, onChange, example, type = "text", unit, aside, ...rest } = props;
  const { label, hideLabel, hint, problem, note, isOff, isLoading, className, ...native } = rest;
  const input = useRef<HTMLInputElement>(null);
  useEarly(input, (early) => early.value !== value && onChange(early.value));
  return (
    <FieldShell {...{ label, hideLabel, hint, problem, note, isOff, isLoading, className }}>
      {(control) => (
        <div className={styles.line} onPointerDown={lightFromTouch} data-thread>
          <input
            {...native}
            {...control}
            ref={input}
            type={type}
            className={classes(writing.control, unit && writing.measured)}
            value={value}
            placeholder={example}
            onChange={(event) => onChange(event.target.value)}
          />
          {unit && (
            <label htmlFor={control.id} className={writing.unit}>
              {unit}
            </label>
          )}
          {aside}
        </div>
      )}
    </FieldShell>
  );
}
