"use client";

import { useId, type KeyboardEvent } from "react";
import type { Minutes } from "@/application/contracts";
import { clock } from "@/content/format";
import { Group } from "./group";
import styles from "./hours.module.css";
import { EmptyPick, Pick } from "./pick";

export interface HourGroup {
  /** "Manhã". Só aparece quando há hora demais para achar de uma olhada. */
  label: string;
  starts: readonly Minutes[];
}

interface HoursProps {
  legend: string;
  groups: readonly HourGroup[];
  value: Minutes | null;
  /** Avisa a cada mudança, também na seta segurada: é o que faz o sol andar. */
  onChange: (start: Minutes) => void;
  /** Horas que alguém marcou enquanto a pessoa escolhia. */
  taken?: readonly Minutes[];
  problem?: string | null | undefined;
  /** Os lugares aparecem vazios, na mesma altura. */
  isLoading?: boolean;
}

/** Até aqui a pessoa acha a hora sem "Manhã" e "Tarde" escritos. */
const FEW = 8;

export function Hours({ legend, groups, value, onChange, taken = [], problem, isLoading }: HoursProps) {
  const name = useId();
  const all = groups.flatMap(({ starts }) => starts);
  const shown = all.length > FEW ? groups.filter(({ starts }) => starts.length > 0) : [{ label: "", starts: all }];
  return (
    <Group legend={legend} problem={problem} isLoading={isLoading} onKeyDown={moveByRow}>
      {isLoading ? (
        <div className={styles.grid}>
          {Array.from({ length: FEW }, (_, index) => (
            <EmptyPick key={index} className={styles.hour} wordClassName={styles.time}>
              00h00
            </EmptyPick>
          ))}
        </div>
      ) : (
        shown.map(({ label, starts }) => (
          <div key={label} className={styles.period}>
            {label && <p className={styles.label}>{label}</p>}
            <div className={styles.grid}>
              {starts.map((start) => (
                <Pick
                  key={start}
                  type="radio"
                  name={name}
                  value={start}
                  isChosen={start === value}
                  isOff={taken.includes(start)}
                  className={styles.hour}
                  wordClassName={styles.time}
                  onChoose={() => onChange(start)}
                >
                  {clock(start)}
                </Pick>
              ))}
            </div>
          </div>
        ))
      )}
    </Group>
  );
}

/** Numa grade, para baixo é a hora de baixo. O navegador iria para a do lado; esquerda e direita ficam com ele. */
function moveByRow(event: KeyboardEvent<HTMLElement>) {
  const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (!step || !(event.target instanceof HTMLInputElement)) return;
  const here = event.target.getBoundingClientRect();
  const sideways = (box: DOMRect) => Math.abs(box.left - here.left);
  const [next] = [...event.currentTarget.querySelectorAll<HTMLInputElement>("input:enabled")]
    .map((input) => ({ input, box: input.getBoundingClientRect() }))
    .filter(({ box }) => (box.top - here.top) * step > 1)
    .sort((a, b) => (a.box.top - b.box.top) * step || sideways(a.box) - sideways(b.box));
  // Na última linha a seta segue o caminho do navegador, que dá a volta.
  if (!next) return;
  event.preventDefault();
  next.input.focus();
  next.input.click();
}
