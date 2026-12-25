"use client";

import { type CSSProperties, type KeyboardEvent, useState } from "react";
import type { Day, Minutes, Slot } from "@/application/contracts";
import { agenda as words } from "@/content/agenda";
import { clock, weekday } from "@/content/format";
import { classes } from "@/features/ui/classes";
import { CellView } from "./cell";
import { keyOf, nextCell } from "./cell-keys";
import { type Sketch, sketchOn } from "./sketch";
import { SketchView } from "./sketch-view";
import styles from "./week-grid.module.css";
import { type Cell, cellsOf, type WeekShape } from "./week-shape";

export interface WeekActions {
  onEmpty: (slot: Slot) => void;
  onVisit: (id: string) => void;
  onBlock: (id: string, day: Day) => void;
}

interface WeekGridProps extends WeekActions {
  shape: WeekShape;
  now: Slot;
  /** Quanto dura o encaixe que se abre ao tocar no vazio. */
  duration: Minutes;
  /** A chave do que está aberto ao lado. */
  opened: string | null;
  sketch: Sketch | null;
  isLoading: boolean;
}

const HOUR = 60;
/** A altura que uma linha de texto pede. A consulta mais curta da semana tem que caber uma. */
const LINE = 24;
const [SHORTEST_HOUR, TALLEST_HOUR] = [48, 144];

/** A semana desenhada em escala: consulta é peça, livre é pedra vazia, fora do expediente é rebaixo. */
export function WeekGrid({ shape, now, duration, opened, sketch, isLoading, ...actions }: WeekGridProps) {
  const { days, range, shortest } = shape;
  const hours = (range.end - range.start) / HOUR;
  const tall = Math.min(TALLEST_HOUR, Math.max(SHORTEST_HOUR, (LINE * HOUR) / shortest));
  const columns = days.map((agenda) => ({ agenda, cells: cellsOf(agenda, range) }));

  // Uma parada só no caminho do Tab: dentro, quem anda são as setas.
  const isTouched = (day: Day, { type }: Cell) => day >= now.day || type === "visit" || type === "block";
  const keys = columns.flatMap(({ agenda: { day }, cells }) =>
    cells.filter((cell) => isTouched(day, cell)).map((cell) => keyOf(day, cell)),
  );
  const [reached, setReached] = useState<string | null>(null);
  const today = columns.find(({ agenda }) => agenda.day === now.day);
  const first = today?.cells.find(({ end }) => end > now.start);
  const entry =
    [opened, reached].find((key) => key !== null && keys.includes(key)) ??
    (today && first ? keyOf(today.agenda.day, first) : keys[0]);

  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const next = nextCell(event.currentTarget, event.target, event.key);
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  const isNowShown = today && range.start <= now.start && now.start <= range.end;
  return (
    <div
      className={classes(styles.week, isLoading && styles.loading)}
      style={
        {
          "--days": days.length,
          "--hours": hours,
          "--least": `${tall}px`,
          "--now": (now.start - range.start) / HOUR,
        } as CSSProperties
      }
      role="group"
      aria-label={words.title}
      aria-busy={isLoading || undefined}
      onKeyDown={walk}
      onFocus={({ target }) => setReached(target.dataset.cell ?? null)}
    >
      <div className={styles.scale} aria-hidden="true">
        {Array.from({ length: hours + 1 }, (_, index) => {
          const time = range.start + index * HOUR;
          const isCovered = isNowShown && Math.abs(time - now.start) < 20;
          return (
            <span key={time} className={styles.tick} style={{ "--at": index } as CSSProperties}>
              {!isCovered && clock(time)}
            </span>
          );
        })}
        {isNowShown && <span className={styles.nowTime}>{clock(now.start)}</span>}
      </div>
      {columns.map(({ agenda, cells }) => {
        const { day, items } = agenda;
        const isToday = day === now.day;
        const draft = sketchOn(sketch, day);
        return (
          <section
            key={day}
            className={classes(styles.column, isToday && styles.today, day < now.day && styles.past)}
            aria-label={words.day(day)}
          >
            <h2 className={styles.day} aria-current={isToday ? "date" : undefined}>
              <span className={styles.date}>
                {weekday(day).slice(0, 3)} <b>{Number(day.slice(8))}</b>
              </span>
              <span className={styles.amount}>{items.length > 0 && words.amount(items.length)}</span>
            </h2>
            <ul className={styles.cells}>
              {cells.map((cell) => {
                const key = keyOf(day, cell);
                return (
                  <CellView
                    key={key}
                    id={key}
                    cell={cell}
                    day={day}
                    origin={range.start}
                    duration={duration}
                    canFitIn={day >= now.day}
                    isPast={day < now.day || (isToday && cell.end <= now.start)}
                    progress={
                      isToday && cell.type === "visit" && cell.start <= now.start && now.start < cell.end
                        ? (now.start - cell.start) / (cell.end - cell.start)
                        : null
                    }
                    isOpened={key === opened}
                    isEntry={key === entry}
                    {...actions}
                  />
                );
              })}
              {draft && <SketchView sketch={draft} range={range} />}
            </ul>
            {isToday && isNowShown && (
              <p className={styles.now}>
                <span>
                  {words.now}, {clock(now.start)}
                </span>
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
