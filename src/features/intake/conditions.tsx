"use client";

import { type ComponentProps, useEffect, useId, useRef, useState } from "react";
import { intake } from "@/content/intake";
import type { OptionOf } from "@/domain/intake/fields";
import { Button, ChooseMany } from "@/features/ui";
import { Flow } from "./flow-of-words";
import styles from "./intake.module.css";
import { inReadingOrder, isMild } from "./reading-order";

type ConditionsProps = ComponentProps<typeof ChooseMany<OptionOf<"conditions"> | (string & {})>>;

/** A lista mais comprida: primeiro o que é comum ou grave. O que é leve abre com um toque, no fim, sem mexer no resto. */
export function Conditions({ options, values, ...props }: ConditionsProps) {
  const [isOpen, setOpen] = useState(() => values.some(isMild));
  const list = useRef<HTMLDivElement>(null);
  const isTouched = useRef(false);
  const id = useId();
  const ordered = inReadingOrder(options);

  // O botão some: o foco vai para a primeira que apareceu.
  useEffect(() => {
    if (!isOpen || !isTouched.current) return;
    [...(list.current?.querySelectorAll("input") ?? [])]
      .find(({ value }) => isMild(value))
      ?.focus({ preventScroll: true });
  }, [isOpen]);

  const { open, inside } = intake.moreConditions;
  return (
    <div ref={list}>
      <Flow>
        <ChooseMany {...props} values={values} options={isOpen ? ordered : ordered.filter(({ id }) => !isMild(id))} />
      </Flow>
      {!isOpen && (
        <div className={styles.more}>
          <Button
            look="quiet"
            aria-expanded={false}
            aria-describedby={id}
            onClick={() => {
              isTouched.current = true;
              setOpen(true);
            }}
          >
            {open}
          </Button>
          <span id={id}>{inside}</span>
        </div>
      )}
    </div>
  );
}
