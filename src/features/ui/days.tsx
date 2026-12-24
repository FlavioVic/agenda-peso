"use client";

import { useId } from "react";
import type { Day } from "@/application/contracts";
import { dateOf, weekday } from "@/content/format";
import { BackIcon } from "@/design";
import { classes } from "./classes";
import styles from "./days.module.css";
import { Group } from "./group";
import { EmptyPick, Pick } from "./pick";
import { useStrip } from "./use-strip";

export interface DayOption {
  day: Day;
  /** Dia sem vaga continua à vista, apagado: quem procura a quarta-feira acha a quarta-feira. */
  isFree: boolean;
}

interface DaysProps {
  legend: string;
  days: readonly DayOption[];
  value: Day | null;
  onChange: (day: Day) => void;
  /** O dia por extenso, para quem ouve a tela, dizendo também quando não tem vaga. */
  nameOf: (option: DayOption) => string;
  /** Nomes das setas, que só aparecem no computador. */
  earlier: string;
  later: string;
  problem?: string | null | undefined;
  /** Os lugares aparecem vazios, na mesma altura. */
  isLoading?: boolean;
}

/** Faixa de dias com encaixe. Cinco à vista no celular, sete quando a coluna é larga. */
export function Days(props: DaysProps) {
  const { legend, days, value, onChange, nameOf, earlier, later, problem, isLoading } = props;
  const name = useId();
  const { strip, ends, turnPage } = useStrip(value);
  const arrow = (className: string | undefined, label: string, isAtEnd: boolean, direction: 1 | -1) => (
    <button
      type="button"
      className={classes(styles.arrow, className)}
      aria-label={label}
      disabled={isAtEnd || isLoading}
      onClick={() => turnPage(direction)}
    >
      <BackIcon />
    </button>
  );
  return (
    <Group className={styles.group} legend={legend} problem={problem} isLoading={isLoading}>
      <div className={styles.frame}>
        <div ref={strip} className={styles.strip}>
          {isLoading
            ? Array.from({ length: 7 }, (_, index) => (
                <EmptyPick key={index} className={styles.day} wordClassName={styles.date}>
                  <span className={styles.weekday}>&nbsp;</span>
                  <span className={styles.number}>00</span>
                </EmptyPick>
              ))
            : days.map((option, index) => (
                <Pick
                  key={option.day}
                  type="radio"
                  name={name}
                  value={option.day}
                  isChosen={option.day === value}
                  isOff={!option.isFree}
                  spoken={nameOf(option)}
                  className={styles.day}
                  wordClassName={styles.date}
                  onChoose={() => onChange(option.day)}
                >
                  <span className={styles.weekday}>{weekday(option.day).slice(0, 3)}</span>
                  <span className={styles.number}>{Number(option.day.slice(8))}</span>
                  {startsMonth(days, index) && <span className={styles.month}>{monthOf(option.day)}</span>}
                </Pick>
              ))}
        </div>
        {arrow(styles.earlier, earlier, ends.atStart, -1)}
        {arrow(styles.later, later, ends.atEnd, 1)}
      </div>
    </Group>
  );
}

/** "fev", no primeiro dia de cada mês que começa dentro da faixa. */
const monthOf = (day: Day) => dateOf(day).split(" de ")[1]?.slice(0, 3);
const startsMonth = (days: readonly DayOption[], index: number) =>
  index > 0 && days[index]?.day.slice(0, 7) !== days[index - 1]?.day.slice(0, 7);
