"use client";

import { useRef } from "react";
import { CloseIcon, SearchIcon } from "@/design";
import { cleanPhone } from "@/domain/patient/phone";
import { classes } from "./classes";
import { FieldShell, type FieldProps } from "./field";
import styles from "./field.module.css";
import { cleanNumber } from "./number";
import { maskPhone } from "./phone";
import { TextField } from "./text-field";
import { lightFromTouch } from "./thread";
import { useEarly } from "./use-early";
import { useMask } from "./use-mask";
import writing from "./writing.module.css";

interface ValueProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  example?: string | undefined;
  enterKeyHint?: "next" | "done" | "go" | "send" | "search" | undefined;
}

interface PhoneFieldProps extends ValueProps {
  /** `false` quando o telefone é de outra pessoa, para o navegador não oferecer o de quem digita. */
  isOwn?: boolean;
}

/** WhatsApp. Entrega só os dígitos, com DDD. */
export function PhoneField({ value, onChange, example, enterKeyHint, isOwn = true, ...shell }: PhoneFieldProps) {
  const mask = useMask({ value, onChange, format: maskPhone, clean: cleanPhone });
  return (
    <FieldShell {...shell}>
      {(control) => (
        <div className={styles.line} onPointerDown={lightFromTouch} data-thread>
          <input
            {...control}
            {...mask}
            type="tel"
            inputMode="tel"
            autoComplete={isOwn ? "tel-national" : "off"}
            enterKeyHint={enterKeyHint}
            className={classes(writing.control, writing.figures)}
            placeholder={example}
          />
        </div>
      )}
    </FieldShell>
  );
}

interface NumberFieldProps extends ValueProps {
  /** "kg", "cm". Fica ao lado do número, e não depois da linha. */
  unit?: string;
  decimals?: number;
}

/** Número com unidade. Aceita vírgula e ponto, guarda vírgula. */
export function NumberField({ onChange, decimals = 1, ...props }: NumberFieldProps) {
  return (
    <TextField
      {...props}
      inputMode={decimals > 0 ? "decimal" : "numeric"}
      autoComplete="off"
      onChange={(typed) => onChange(cleanNumber(typed, decimals))}
    />
  );
}

interface SearchFieldProps extends ValueProps {
  /** Nome do botão que esvazia. */
  clear: string;
}

export function SearchField({ value, onChange, example, clear, ...shell }: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  useEarly(input, (early) => early.value !== value && onChange(early.value));
  return (
    <FieldShell {...shell}>
      {(control) => (
        <div className={styles.line} onPointerDown={lightFromTouch} data-thread role="search">
          <span className={writing.icon}>
            <SearchIcon size="1.25rem" />
          </span>
          <input
            {...control}
            ref={input}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            className={writing.control}
            value={value}
            placeholder={example}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape" || !value) return;
              event.preventDefault();
              onChange("");
            }}
          />
          {value && (
            <button
              type="button"
              className={writing.clear}
              aria-label={clear}
              onClick={(event) => {
                onChange("");
                event.currentTarget.parentElement?.querySelector("input")?.focus();
              }}
            >
              <CloseIcon size="1.25rem" />
            </button>
          )}
        </div>
      )}
    </FieldShell>
  );
}
