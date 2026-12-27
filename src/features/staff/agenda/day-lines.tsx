"use client";

import { type CSSProperties, Fragment } from "react";
import type { DayAgenda, Slot } from "@/application/contracts";
import { agenda as words } from "@/content/agenda";
import { appointment as appointmentWords } from "@/content/appointment";
import { clock } from "@/content/format";
import { today } from "@/content/today";
import { overlaps } from "@/domain/scheduling/periods";
import { type DayLine, planDay } from "@/features/staff/today/day-lines";
import nowLine from "@/features/staff/today/now-line.module.css";
import { classes } from "@/features/ui/classes";
import { blockKey, visitKey } from "./cell-keys";
import styles from "./day-lines.module.css";
import { nameOfBlock, situationOf } from "./visit-words";
import type { WeekActions } from "./week-grid";

interface DayLinesProps extends WeekActions {
  agenda: DayAgenda;
  now: Slot;
}

/** O dia no celular: as mesmas linhas de Hoje, e aqui o livre também se toca. */
export function DayLines({ agenda, now, ...actions }: DayLinesProps) {
  const { day, hours, items, blocks } = agenda;
  const isToday = day === now.day;
  const plan = planDay(agenda, isToday ? now.start : null);
  const lines = day < now.day ? plan.lines.filter(({ type }) => type !== "free") : plan.lines;
  const between = (
    <li className={classes(styles.line, styles.between, nowLine.running)} aria-current="time">
      <span className={styles.time}>
        {words.now}, {clock(now.start)}
      </span>
    </li>
  );
  return (
    <section aria-label={words.day(day)}>
      <h2 className={styles.date}>{words.day(day)}</h2>
      {items.length === 0 && blocks.length === 0 && (
        <p className={styles.empty}>{hours.length > 0 ? words.emptyDay : words.closedDay}</p>
      )}
      <ol className={styles.lines}>
        {lines.map((line, index) => {
          const isHere = isToday && plan.now?.index === index;
          return (
            <Fragment key={`${line.type} ${line.start}`}>
              {isHere && plan.now?.progress === null && between}
              <Line line={line} agenda={agenda} progress={isHere ? (plan.now?.progress ?? null) : null} {...actions} />
            </Fragment>
          );
        })}
        {isToday && lines.length > 0 && plan.now?.index === lines.length && between}
      </ol>
    </section>
  );
}

interface LineProps extends WeekActions {
  line: DayLine;
  agenda: DayAgenda;
  progress: number | null;
}

function Line({ line, agenda: { day, blocks }, progress, onEmpty, onVisit, onBlock }: LineProps) {
  const isNow = progress !== null;
  const shared = { type: "button", className: styles.face } as const;
  return (
    <li
      className={classes(styles.line, styles[line.type], line.isPast && styles.past, isNow && nowLine.running)}
      style={isNow ? ({ "--done": progress } as CSSProperties) : undefined}
      aria-current={isNow ? "time" : undefined}
    >
      {line.type === "visit" && (
        <button {...shared} data-cell={visitKey(line.appointment.id)} onClick={() => onVisit(line.appointment.id)}>
          <span className={styles.hour}>{clock(line.start)}</span>
          <span className={styles.name}>{line.appointment.patient.name}</span>
          <span className={styles.about}>
            <span className={styles.detail}>{appointmentWords.type(line.appointment.kind, line.appointment.mode)}</span>
            <span className={styles.aside}>{situationOf(line.appointment)}</span>
          </span>
          {blocks.some((block) => overlaps(block, line)) && <span className={styles.blocked}>{words.insideBlock}</span>}
        </button>
      )}
      {line.type === "block" && (
        <button {...shared} data-cell={blockKey(line.id, day)} onClick={() => onBlock(line.id, day)}>
          <span className={styles.hour}>{clock(line.start)}</span>
          <span className={styles.quiet}>
            {nameOfBlock(blocks.find(({ id }) => id === line.id) ?? { ...line, source: "manual" })}
          </span>
        </button>
      )}
      {line.type === "free" && (
        <button {...shared} data-cell={`free ${day} ${line.start}`} onClick={() => onEmpty({ day, start: line.start })}>
          <span className={styles.quiet}>{today.day.free(line)}</span>
          <span className={styles.aside}>{words.fitIn.open}</span>
        </button>
      )}
    </li>
  );
}
