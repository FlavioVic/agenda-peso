"use client";

import { useState } from "react";
import type { Minutes } from "@/application/contracts";
import { clock } from "@/content/format";
import { readClock } from "./clock-text";
import type { FieldProps } from "./field";
import { TextField } from "./text-field";

interface HourFieldProps extends FieldProps {
  value: Minutes | null;
  /** Nulo enquanto o que está escrito não é uma hora. */
  onChange: (value: Minutes | null) => void;
  example?: string;
}

/** Uma hora digitada como se fala: "8", "830" ou "8h30". Ao sair do campo, vira "8h30". */
export function HourField({ value, onChange, ...props }: HourFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextField
      {...props}
      value={draft ?? (value === null ? "" : clock(value))}
      inputMode="text"
      autoComplete="off"
      onChange={(typed) => {
        setDraft(typed);
        onChange(readClock(typed));
      }}
      // O que não é hora continua escrito, para a pessoa ver o que errou.
      onBlur={() => setDraft((typed) => (typed !== null && readClock(typed) === null && typed.trim() ? typed : null))}
    />
  );
}
