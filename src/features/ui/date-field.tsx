"use client";

import { useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { classes } from "./classes";
import styles from "./date-field.module.css";
import {
  isComplete,
  PART_LENGTH,
  PART_NAMES,
  readPasted,
  wrongParts,
  type DateParts,
  type PartName,
} from "./date-parts";
import { FieldShell, type FieldProps } from "./field";
import field from "./field.module.css";
import { lightFromTouch } from "./thread";
import { useEarly } from "./use-early";
import writing from "./writing.module.css";

interface DateFieldProps extends FieldProps {
  value: DateParts;
  onChange: (value: DateParts) => void;
  names: Record<PartName, string>;
  /** Para o navegador oferecer a data de quem está digitando. */
  isBirthday?: boolean;
}

/** Quem está acostumado a apertar Tab entre os campos aperta mesmo depois de o campo ter passado sozinho. */
const HABIT = 600;

/** Dia, mês e ano. Cheio, o campo passa para o próximo; vazio, apagar volta para o anterior. */
export function DateField({ value, onChange, names, isBirthday = false, ...shell }: DateFieldProps) {
  const inputs = useRef(new Map<PartName, HTMLInputElement | null>());
  const movedAt = useRef(-Infinity);
  const group = useRef<HTMLDivElement>(null);
  useEarly(group, (early) => {
    const typed = [...early.querySelectorAll("input")].map((input) => input.value);
    if (PART_NAMES.every((part, index) => typed[index] === value[part])) return;
    const [day, month, year] = PART_NAMES.map((part, index) =>
      typed[index]!.replace(/\D/g, "").slice(0, PART_LENGTH[part]),
    );
    onChange({ day: day!, month: month!, year: year! });
  });
  const wrong = wrongParts(value);
  const focus = (index: number) => {
    const part = PART_NAMES[index];
    const input = part && inputs.current.get(part);
    input?.focus();
    input?.select();
  };
  const write = (part: PartName, typed: string, index: number, at: number) => {
    const digits = typed.replace(/\D/g, "").slice(0, PART_LENGTH[part]);
    const isLonger = digits.length > value[part].length;
    onChange({ ...value, [part]: digits });
    if (!isLonger || !isComplete(part, digits) || part === "year") return;
    movedAt.current = at;
    focus(index + 1);
  };
  const press = (event: KeyboardEvent, part: PartName, index: number) => {
    const isLateTab = event.key === "Tab" && !event.shiftKey && event.timeStamp - movedAt.current < HABIT;
    const isGoingBack = event.key === "Backspace" && !value[part];
    if (isLateTab || isGoingBack) event.preventDefault();
    if (isGoingBack) focus(index - 1);
    movedAt.current = -Infinity;
  };
  const paste = (event: ClipboardEvent) => {
    const pasted = readPasted(event.clipboardData.getData("text"));
    if (!pasted) return;
    event.preventDefault();
    onChange(pasted);
    focus(PART_NAMES.length - 1);
  };
  return (
    <FieldShell {...shell} as="group">
      {({ id, ...control }) => (
        <div ref={group} className={styles.parts} onPaste={paste}>
          {PART_NAMES.map((part, index) => (
            <div key={part} className={classes(styles.part, styles[part])}>
              <label htmlFor={`${id}-${part}`} className={field.label}>
                {names[part]}
              </label>
              <div className={field.line} onPointerDown={lightFromTouch} data-thread>
                <input
                  {...control}
                  ref={(input) => {
                    inputs.current.set(part, input);
                  }}
                  id={`${id}-${part}`}
                  className={classes(writing.control, writing.figures)}
                  type="text"
                  inputMode="numeric"
                  aria-invalid={(control["aria-invalid"] && wrong.includes(part)) || undefined}
                  autoComplete={isBirthday ? `bday-${part}` : "off"}
                  value={value[part]}
                  onChange={(event) => write(part, event.target.value, index, event.timeStamp)}
                  onKeyDown={(event) => press(event, part, index)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </FieldShell>
  );
}
