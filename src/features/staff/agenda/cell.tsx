"use client";

import { type CSSProperties, type PointerEvent, useState } from "react";
import type { Day, Minutes } from "@/application/contracts";
import { agenda as words } from "@/content/agenda";
import { appointment as appointmentWords } from "@/content/appointment";
import { modeNames } from "@/content/booking";
import { clock } from "@/content/format";
import { today } from "@/content/today";
import type { Period } from "@/domain/scheduling/types";
import { classes } from "@/features/ui/classes";
import styles from "./cell.module.css";
import { nameOfBlock, situationOf } from "./visit-words";
import type { WeekActions } from "./week-grid";
import { type Cell, startIn } from "./week-shape";

interface CellViewProps extends WeekActions {
  id: string;
  cell: Cell;
  day: Day;
  /** A hora do alto da coluna. */
  origin: Minutes;
  duration: Minutes;
  isPast: boolean;
  /** Marcar num dia que já passou é engano de toque. Hoje, a hora que passou ainda vale: a pessoa está na sala. */
  canFitIn: boolean;
  /** De 0 a 1, quanto já passou da que está acontecendo. Nulo nas outras. */
  progress: number | null;
  isOpened: boolean;
  isEntry: boolean;
}

/** Onde a peça fica e quanto dura, em horas: o CSS multiplica pela altura de uma. */
export const placeOf = ({ start, end }: Period, origin: Minutes) =>
  ({ "--at": (start - origin) / 60, "--lasts": (end - start) / 60 }) as CSSProperties;

export function CellView({ cell, origin, isPast, progress, isOpened, ...props }: CellViewProps) {
  return (
    <li
      className={classes(
        styles.cell,
        styles[cell.type],
        isPast && styles.past,
        progress !== null && styles.running,
        isOpened && styles.opened,
      )}
      style={{ ...placeOf(cell, origin), "--done": progress ?? 0 } as CSSProperties}
    >
      <Face cell={cell} isOpened={isOpened} {...props} />
    </li>
  );
}

function Face({
  id,
  cell,
  day,
  duration,
  canFitIn,
  isOpened,
  isEntry,
  onEmpty,
  onVisit,
  onBlock,
}: Omit<CellViewProps, "origin" | "isPast" | "progress">) {
  const shared = { "data-cell": id, tabIndex: isEntry ? 0 : -1, className: styles.face, type: "button" } as const;
  if (cell.type === "visit") {
    const { appointment, isBlocked, start, end } = cell;
    const { patient, kind, mode } = appointment;
    const type = appointmentWords.type(kind, mode);
    const situation = situationOf(appointment);
    const isLong = end - start >= 45;
    const mark =
      appointment.status === "no_show" ? situation : mode === "online" && !isLong && modeNames.online.toLowerCase();
    const note = isLong && (isBlocked ? words.insideBlock : type);
    // Primeiro o que está escrito, na ordem em que se vê: quem comanda por voz fala o que lê.
    const about = new Set([clock(start), patient.name, mark, note, type, situation, isBlocked && words.insideBlock]);
    return (
      <button
        {...shared}
        className={classes(styles.face, isBlocked && styles.blocked)}
        aria-label={[...about].filter(Boolean).join(", ")}
        aria-expanded={isOpened}
        onClick={() => onVisit(appointment.id)}
      >
        <span className={styles.line}>
          <span className={styles.hour}>{clock(start)}</span> <span className={styles.name}>{patient.name}</span>
          {mark && (
            <>
              {" "}
              <span className={classes(styles.mark, appointment.status !== "no_show" && styles.mode)}>{mark}</span>
            </>
          )}
        </span>{" "}
        {note && <span className={styles.type}>{note}</span>}
      </button>
    );
  }
  if (cell.type === "block") {
    const name = nameOfBlock(cell.block);
    return (
      <button
        {...shared}
        aria-label={`${name}, ${words.block.period(cell)}`}
        aria-expanded={isOpened}
        onClick={() => onBlock(cell.block.id, day)}
      >
        <span className={styles.reason}>{name}</span>
      </button>
    );
  }
  return canFitIn && <Empty shared={shared} cell={cell} day={day} duration={duration} onEmpty={onEmpty} />;
}

interface EmptyProps extends Pick<CellViewProps, "day" | "duration" | "onEmpty"> {
  shared: object;
  cell: Period & { type: "free" | "closed" };
}

/** O vazio. O mouse mostra a hora que o toque escolheria; pelo teclado, é a primeira do vão. */
function Empty({ shared, cell, day, duration, onEmpty }: EmptyProps) {
  const [near, setNear] = useState<Minutes | null>(null);
  const startAt = (event: { clientY: number; currentTarget: HTMLElement }) => {
    const { top, height } = event.currentTarget.getBoundingClientRect();
    const touched = cell.start + ((event.clientY - top) / height) * (cell.end - cell.start);
    return startIn(cell, touched, duration);
  };
  const label = words.fitIn.openAt({ day, start: cell.start });
  return (
    <button
      {...shared}
      aria-label={cell.type === "free" ? `${today.day.free(cell)}. ${label}` : label}
      onPointerMove={(event: PointerEvent<HTMLButtonElement>) =>
        event.pointerType === "mouse" && setNear(startAt(event))
      }
      onPointerLeave={() => setNear(null)}
      // Enter e espaço chegam como toque sem lugar.
      onClick={(event) => onEmpty({ day, start: event.detail === 0 ? cell.start : startAt(event) })}
    >
      {near !== null && (
        <span
          className={styles.near}
          style={placeOf({ start: near, end: Math.min(near + duration, cell.end) }, cell.start)}
        >
          {clock(near)}
        </span>
      )}
    </button>
  );
}
