"use client";

import { type CSSProperties, useId } from "react";
import type { Day, Slot } from "@/application/contracts";
import { agenda as words } from "@/content/agenda";
import { booking } from "@/content/booking";
import { weekday } from "@/content/format";
import { classes } from "@/features/ui/classes";
import { Group } from "@/features/ui/group";
import { Pick } from "@/features/ui/pick";
import { placeOf } from "./cell";
import { type Sketch, sketchOn } from "./sketch";
import { cellsOf, type WeekShape } from "./week-shape";
import styles from "./week-strip.module.css";

interface WeekStripProps {
  shape: WeekShape;
  day: Day;
  now: Slot;
  sketch: Sketch | null;
  onDay: (day: Day) => void;
}

/** A semana inteira em miniatura, no alto do celular: onde está cheio se vê sem abrir dia por dia. */
export function WeekStrip({ shape: { days, range }, day, now, sketch, onDay }: WeekStripProps) {
  const name = useId();
  const hours = (range.end - range.start) / 60;
  return (
    <Group legend={booking.time.groups.days} className={styles.strip}>
      <div className={styles.days} style={{ "--days": days.length, "--hours": hours } as CSSProperties}>
        {days.map((agenda) => {
          const isToday = agenda.day === now.day;
          const draft = sketchOn(sketch, agenda.day);
          const { length } = agenda.items;
          return (
            <Pick
              key={agenda.day}
              type="radio"
              name={name}
              value={agenda.day}
              isChosen={agenda.day === day}
              spoken={[words.day(agenda.day), length > 0 && words.amount(length)].filter(Boolean).join(", ")}
              className={classes(styles.day, agenda.day < now.day && styles.past)}
              wordClassName={styles.word}
              onChoose={() => onDay(agenda.day)}
            >
              <span className={styles.weekday}>{weekday(agenda.day).slice(0, 3)}</span>
              <span className={styles.number}>{Number(agenda.day.slice(8))}</span>
              <span className={styles.sketch}>
                {cellsOf(agenda, range).map((cell) => (
                  <span
                    key={`${cell.type} ${cell.start}`}
                    className={classes(
                      styles.piece,
                      styles[cell.type],
                      cell.type === "visit" && cell.isBlocked && styles.blocked,
                    )}
                    style={placeOf(cell, range.start)}
                  />
                ))}
                {draft && <span className={classes(styles.piece, styles.draft)} style={placeOf(draft, range.start)} />}
                {isToday && range.start <= now.start && now.start <= range.end && (
                  <span className={styles.now} style={{ "--at": (now.start - range.start) / 60 } as CSSProperties} />
                )}
              </span>
            </Pick>
          );
        })}
      </div>
    </Group>
  );
}
