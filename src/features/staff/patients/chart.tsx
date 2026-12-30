"use client";

import { useMemo, type KeyboardEvent, type PointerEvent } from "react";
import type { MeasureSeries } from "@/application/contracts";
import { fullDate } from "@/content/format";
import { measures as words } from "@/content/patients";
import { classes } from "@/features/ui/classes";
import styles from "./chart.module.css";
import { draw, labelPlace, nearest, type Spot } from "./chart-scale";
import { measureText } from "@/domain/patient/measure-text";

interface ChartProps {
  series: MeasureSeries;
  selectedId: string;
  onSelect: (id: string) => void;
}

/** Acima disto os pontos se encostariam em 390 px: ficam miúdos, e a linha é que se lê. */
const ROOMY = 16;
/** Um nome por linha em cima do desenho. Com mais trocas que isto fica só o risco, e o nome sai na leitura do ponto. */
const NAMED_CHANGES = 2;
const STEPS: Record<string, number> = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageUp: 5,
  PageDown: -5,
};

/**
 * Uma linha, sem meta, sem seta e sem cor que julgue. Quem toca, passa o mouse ou usa as setas lê o valor e o dia de cada
 * ponto. Tudo em porcentagem: o desenho já sai certo do servidor, em qualquer largura.
 */
export function Chart({ series, selectedId, onSelect }: ChartProps) {
  const { ticks, spots, strokes, changes } = useMemo(() => draw(series.points), [series.points]);
  const index = Math.max(
    0,
    spots.findIndex(({ id }) => id === selectedId),
  );
  const selected = spots[index]!;
  const label = labelPlace(strokes, selected);
  const names = changes.length <= NAMED_CHANGES ? changes : [];
  const select = (spot: Spot | undefined) => spot && spot.id !== selectedId && onSelect(spot.id);

  const follow = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    select(nearest(spots, ((event.clientX - left) / width) * 100));
  };
  const press = (event: KeyboardEvent) => {
    const last = spots.length - 1;
    const step = STEPS[event.key];
    const target = event.key === "Home" ? 0 : event.key === "End" ? last : step && index + step;
    if (target === undefined) return;
    event.preventDefault();
    select(spots[Math.min(last, Math.max(0, target))]);
  };

  return (
    <div className={styles.chart}>
      <p className={styles.reading} aria-hidden="true">
        {fullDate(selected.day)}
        {selected.method && <span>{selected.method}</span>}
      </p>
      <div className={styles.frame} style={{ marginTop: `${1.75 * (1 + names.length)}rem` }}>
        {ticks.map(({ value, y }) => (
          <div key={value} className={styles.tick} style={{ top: `${y}%` }} aria-hidden="true">
            <span>{value}</span>
          </div>
        ))}
        <div
          className={styles.plot}
          role="slider"
          tabIndex={0}
          aria-label={words.chart(series.label)}
          aria-valuemin={1}
          aria-valuemax={spots.length}
          aria-valuenow={index + 1}
          aria-valuetext={words.point(measureText(selected.value, series), selected.day)}
          onKeyDown={press}
          onPointerMove={follow}
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            follow(event);
          }}
        >
          {changes.map(({ x }) => (
            <div key={x} className={styles.change} style={{ left: `${x}%` }} />
          ))}
          {names.map(({ x, method }, row) => (
            <span
              key={x}
              className={styles.method}
              // Anda para a esquerda na mesma proporção em que está à direita: nunca sai do desenho.
              style={{ left: `${x}%`, translate: `${-x}% 0`, top: `${-3.25 - 1.375 * (names.length - 1 - row)}rem` }}
            >
              {words.methodChanged(method)}
            </span>
          ))}
          <div className={styles.cursor} style={{ left: `${selected.x}%` }} />
          <svg className={styles.lines} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {strokes.map((stroke) => (
              <polyline key={stroke[0]!.id} points={stroke.map(({ x, y }) => `${x},${y}`).join(" ")} />
            ))}
          </svg>
          {spots.map((spot) => (
            <i
              key={spot.id}
              className={classes(styles.dot, spots.length > ROOMY && styles.small)}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
            />
          ))}
          <i className={styles.selected} style={{ left: `${selected.x}%`, top: `${selected.y}%` }} />
          <b
            className={classes(styles.value, label.isUnder && styles.under)}
            style={{
              left: `${selected.x}%`,
              top: `${label.y}%`,
              translate: `${-selected.x}% ${label.isUnder ? 0 : -100}%`,
            }}
          >
            {measureText(selected.value, series)}
          </b>
        </div>
      </div>
      <p className={styles.ends} aria-hidden="true">
        <span>{fullDate(spots[0]!.day)}</span>
        <span>{fullDate(spots.at(-1)!.day)}</span>
      </p>
    </div>
  );
}
