import Link from "next/link";
import type { CSSProperties } from "react";
import { blocksOn, type Interval, isFree, type Rules, SLOT_STEP } from "@/domain/scheduling/availability";
import { type Day, diffDays, formatTime, fromInstant, type Minutes, minutesUntil, weekdayOf } from "@/domain/scheduling/time";
import type { AppointmentView, BlockView } from "@/server/db/queries";
import { PROFESSIONAL_MAX_DAYS } from "@/server/offers";
import styles from "./agenda.module.css";

export interface AgendaData {
  rules: Rules;
  appointments: AppointmentView[];
  blocks: BlockView[];
}

/** Faixa de horas a desenhar: o expediente, esticado se houver consulta fora dele. */
export function visibleRange({ rules, appointments }: AgendaData, days: Day[]): Interval {
  const intervals = [
    ...days.flatMap((day) => rules.hours[weekdayOf(day)] ?? []),
    ...appointments.filter((item) => days.includes(item.day)),
  ];
  const start = Math.min(8 * 60, ...intervals.map((item) => item.start));
  const end = Math.max(18 * 60, ...intervals.map((item) => item.end));
  return { start: Math.floor(start / 60) * 60, end: Math.ceil(end / 60) * 60 };
}

export function Ruler({ range, scale }: { range: Interval; scale: number }) {
  const hours = Array.from({ length: (range.end - range.start) / 60 }, (_, index) => range.start + index * 60);
  return (
    <div className={styles.ruler} aria-hidden="true">
      {hours.map((hour, index) => (
        <span key={hour} style={{ top: (hour - range.start) * scale + (index === 0 ? 8 : 0) }}>
          {formatTime(hour)}
        </span>
      ))}
    </div>
  );
}

interface Props {
  data: AgendaData;
  day: Day;
  range: Interval;
  /** Pixels por minuto. */
  scale: number;
  now: Date;
  /** Há espaço para dizer se a anamnese chegou. */
  detailed?: boolean;
}

export function DayColumn({ data, day, range, scale, now, detailed }: Props) {
  const { rules, blocks } = data;
  const booked = data.appointments.filter((item) => item.day === day);
  const dayBlocks = blocksOn(blocks, day).filter((block) => block.start < range.end && block.end > range.start);
  const periods = rules.hours[weekdayOf(day)] ?? [];
  const current = fromInstant(now);
  const bookable = diffDays(day, current.day) <= PROFESSIONAL_MAX_DAYS;
  const place = (start: Minutes, end: Minutes) =>
    ({ "--top": `${(start - range.start) * scale}px`, "--height": `${(end - start) * scale}px` }) as CSSProperties;

  const cells = periods.flatMap((period) =>
    Array.from({ length: Math.ceil((period.end - period.start) / SLOT_STEP) }, (_, index) => {
      const start = period.start + index * SLOT_STEP;
      return { start, end: Math.min(start + SLOT_STEP, period.end) };
    }),
  );

  return (
    <div className={styles.column} style={{ height: (range.end - range.start) * scale }}>
      {cells.map((cell) => {
        const open = bookable && minutesUntil(day, cell.start, now) > 0 && isFree({ rules, booked, blocks }, day, cell);
        return open ? (
          <Link
            key={cell.start}
            className={styles.free}
            style={place(cell.start, cell.end)}
            href={`/agenda/marcar?dia=${day}&hora=${formatTime(cell.start)}`}
            prefetch={false}
          >
            {formatTime(cell.start)} livre
          </Link>
        ) : (
          <span key={cell.start} className={styles.free} style={place(cell.start, cell.end)} aria-hidden="true" />
        );
      })}
      {dayBlocks.map((block) => (
        <div
          key={block.id}
          className={`${styles.event} ${styles.block}`}
          style={place(Math.max(block.start, range.start), Math.min(block.end, range.end))}
        >
          <b>{block.reason || "Bloqueado"}</b>
        </div>
      ))}
      {booked.map((item) => {
        const tone = minutesUntil(day, item.end, now) <= 0 ? styles.past : "";
        return (
          <Link
            key={item.id}
            href={`/agenda/consultas/${item.id}`}
            prefetch={false}
            className={`${styles.event} ${tone}`}
            style={place(item.start, item.end)}
          >
            <span>{formatTime(item.start)}</span> <b>{item.patientName}</b> {item.isNew && <span className="tag">Nova</span>}{" "}
            <span>
              {item.serviceName}
              {item.mode === "online" && ", online"}
            </span>
            {detailed && <span className={styles.status}>{item.hasIntake ? "Anamnese pronta" : "Aguardando anamnese"}</span>}
          </Link>
        );
      })}
      {booked.length + dayBlocks.length === 0 && <p className={styles.empty}>{periods.length ? "Sem consultas" : "Não atende"}</p>}
      {day === current.day && current.minutes >= range.start && current.minutes <= range.end && (
        <div className={styles.now} style={place(current.minutes, current.minutes)} />
      )}
    </div>
  );
}
