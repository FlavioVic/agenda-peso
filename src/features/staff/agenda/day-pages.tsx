"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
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

  const width = useRef(0);
  const place = useRef(index);
  useLayoutEffect(() => {
    place.current = index;
  }, [index]);

  // Girar o aparelho muda a largura, e o navegador rola sozinho atrás dela. Quem escolheu o dia foi a pessoa: ele fica.
  useEffect(() => {
    const { current } = strip;
    if (!current) return;
    width.current = current.clientWidth;
    const observer = new ResizeObserver(() => {
      if (current.clientWidth === width.current) return;
      width.current = current.clientWidth;
      clearTimeout(settling.current);
      current.scrollTo({ left: place.current * current.clientWidth, behavior: "instant" });
    });
    observer.observe(current);
    return () => {
      observer.disconnect();
      clearTimeout(settling.current);
    };
  }, []);

  const settle = () => {
    clearTimeout(settling.current);
    const startedAt = strip.current?.clientWidth;
    settling.current = setTimeout(() => {
      const { current } = strip;
      if (!current?.clientWidth || current.clientWidth !== startedAt) return;
      const reached = days[Math.round(current.scrollLeft / current.clientWidth)];
      if (reached && reached.day !== day) onDay(reached.day);
    }, SETTLED_AFTER);
  };

  return (
    <div ref={strip} className={styles.pages} hidden={isAside} aria-busy={isLoading || undefined} onScroll={settle}>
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
