"use client";

import { useLayoutEffect, useRef } from "react";
import { classes } from "./classes";
import { FieldShell, type FieldProps } from "./field";
import styles from "./field.module.css";
import { lightFromTouch } from "./thread";
import { useEarly } from "./use-early";
import writing from "./writing.module.css";

interface LongFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  example?: string | undefined;
  /** Linhas à vista com o campo vazio. Cresce até seis e depois rola. */
  lines?: 1 | 2 | 3 | 4;
  /** Quantas letras cabem. Passar não corta nada: a pessoa lê quanto passou e corta onde quiser. */
  limit?: number;
  /** "Cabem mais 40 letras". Só é dito perto do fim. */
  lettersLeft?: (left: number) => string;
  onFocus?: () => void;
  onBlur?: () => void;
}

const NEAR_THE_END = 100;

/** Texto livre, escrito em linhas de caderno que aparecem conforme a pessoa escreve. */
export function LongField(props: LongFieldProps) {
  const { value, onChange, example, lines = 1, limit = 1000, lettersLeft, onFocus, onBlur, ...shell } = props;
  const area = useRef<HTMLTextAreaElement>(null);
  useEarly(area, (early) => {
    // O campo troca a quebra de linha do Windows pela dele: isso não é a pessoa escrevendo.
    if (early.value !== value.replaceAll("\r\n", "\n")) onChange(early.value);
  });

  // Onde o navegador ainda não cresce o campo sozinho.
  useLayoutEffect(() => {
    if (!area.current || CSS.supports("field-sizing", "content")) return;
    area.current.style.height = "auto";
    area.current.style.height = `${area.current.scrollHeight}px`;
  }, [value]);

  const left = limit - value.length;
  const isNear = left <= NEAR_THE_END;
  return (
    <FieldShell {...shell} note={isNear ? (shell.note ?? lettersLeft?.(left)) : shell.note}>
      {(control) => (
        <div className={classes(styles.line, writing.ruled)} onPointerDown={lightFromTouch} data-thread>
          <textarea
            {...control}
            ref={area}
            className={classes(writing.control, writing.area)}
            rows={lines}
            style={{ minHeight: `calc(${lines} * var(--rule))` }}
            value={value}
            placeholder={example}
            onChange={(event) => onChange(event.target.value)}
            onFocus={onFocus}
            onBlur={onBlur}
          />
        </div>
      )}
    </FieldShell>
  );
}
