"use client";

import { useLayoutEffect, useRef } from "react";
import type { Day, DayAgenda, Slot } from "@/application/contracts";
import { DayLines } from "./day-lines";
import styles from "./day-pages.module.css";
import type { WeekActions } from "./week-grid";

interface DayPagesProps extends WeekActions {
  days: DayAgenda[];
  day: Day;
  now: Slot;
  /** O painel aberto toma o lugar do dia. */
  isAside: boolean;
  isLoading: boolean;
  onDay: (day: Day) => void;
}

const SETTLED_AFTER = 90;
/** Do último toque até a faixa começar a andar, com folga para um celular lento. */
const BY_HAND_FOR = 400;

/** Um dia por vez, passando com o dedo. Quem rola é o navegador; aqui só se descobre onde parou. */
export function DayPages({ days, day, now, isAside, isLoading, onDay, ...actions }: DayPagesProps) {
  const strip = useRef<HTMLDivElement>(null);
  const settling = useRef<ReturnType<typeof setTimeout>>(undefined);
  const index = Math.max(
    0,
    days.findIndex((agenda) => agenda.day === day),
  );
  const wasAside = useRef<boolean | null>(null);

  useLayoutEffect(() => {
    const isBack = wasAside.current !== isAside;
    wasAside.current = isAside;
    const { current } = strip;
    if (!current || isAside) return;
    const left = index * current.clientWidth;
    if (Math.abs(current.scrollLeft - left) < 2) return;
    // Escondida, a faixa perde o lugar: na volta ela já aparece no dia certo.
    current.scrollTo({ left, behavior: isBack ? "instant" : "auto" });
  }, [index, isAside]);

  // O navegador também rola sozinho, quando a tela muda de tamanho. Só quem passa o dedo troca o dia.
  const lastByHand = useRef(-Infinity);
  const isByHand = () => performance.now() - lastByHand.current < BY_HAND_FOR;
  const byHand = () => {
    lastByHand.current = performance.now();
  };

  const settle = () => {
    // O dedo já saiu, e a faixa ainda desliza por causa dele.
    if (isByHand()) byHand();
    clearTimeout(settling.current);
    settling.current = setTimeout(() => {
      const { current } = strip;
      if (!current?.clientWidth) return;
      const reached = days[Math.round(current.scrollLeft / current.clientWidth)];
      if (!reached || reached.day === day) return;
      if (isByHand()) onDay(reached.day);
      else current.scrollTo({ left: index * current.clientWidth, behavior: "instant" });
    }, SETTLED_AFTER);
  };

  return (
    <div
      ref={strip}
      className={styles.pages}
      hidden={isAside}
      aria-busy={isLoading || undefined}
      onScroll={settle}
      onTouchMove={byHand}
      onWheel={byHand}
      onKeyDown={byHand}
    >
      {days.map((agenda, position) => (
        <div
          key={agenda.day}
          className={styles.page}
          data-current={position === index || undefined}
          inert={position !== index}
        >
          <DayLines agenda={agenda} now={now} {...actions} />
        </div>
      ))}
    </div>
  );
}
