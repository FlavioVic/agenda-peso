"use client";

import { type CSSProperties, useState } from "react";
import type { Availability } from "@/domain/scheduling/availability";
import { addDays, type Day, diffDays, formatLongDay, formatMonth, formatTime, type Minutes, weekdayOf } from "@/domain/scheduling/time";
import styles from "./slot-picker.module.css";

export interface ChosenSlot {
  day: Day;
  start: Minutes | null;
}

interface Props {
  available: Availability;
  value: ChosenSlot | null;
  onChange: (slot: ChosenSlot) => void;
}

const NOON = 12 * 60;
const monthOf = (day: Day) => day.slice(0, 7);

function shiftMonth(month: string, amount: number) {
  const first = `${month}-01`;
  return monthOf(amount > 0 ? addDays(first, 32) : addDays(first, -1));
}

export function SlotPicker({ available, value, onChange }: Props) {
  const days = Object.keys(available).sort();
  const [month, setMonth] = useState(() => monthOf(value?.day ?? days[0] ?? new Date().toISOString()));

  if (days.length === 0) return <p className="notice">Não há horários livres nos próximos dias. Tente de novo mais tarde.</p>;

  const first = `${month}-01`;
  const length = diffDays(`${shiftMonth(month, 1)}-01`, first);
  const slots = value ? (available[value.day] ?? []) : [];
  const periods = [
    { title: "Manhã", slots: slots.filter((start) => start < NOON) },
    { title: "Tarde", slots: slots.filter((start) => start >= NOON) },
  ];

  return (
    <div className={styles.picker}>
      <div className="stack tight">
        <div className="row between">
          <button
            type="button"
            aria-label="Mês anterior"
            disabled={month <= monthOf(days[0]!)}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            ‹
          </button>
          <b aria-live="polite">{formatMonth(month)}</b>
          <button
            type="button"
            aria-label="Próximo mês"
            disabled={month >= monthOf(days.at(-1)!)}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            ›
          </button>
        </div>
        <div className={styles.calendar}>
          {["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((name) => (
            <small key={name}>{name}</small>
          ))}
          {Array.from({ length }, (_, index) => {
            const day = addDays(first, index);
            const count = available[day]?.length ?? 0;
            return (
              <button
                key={day}
                type="button"
                style={index === 0 ? { gridColumnStart: weekdayOf(first) + 1 } : undefined}
                aria-pressed={value?.day === day}
                aria-label={`${formatLongDay(day)}, ${count ? `${count} horários livres` : "sem horários"}`}
                disabled={count === 0}
                onClick={() => onChange({ day, start: null })}
              >
                {index + 1}
              </button>
            );
          })}
        </div>
      </div>
      <div className="stack">
        <h3>{value ? formatLongDay(value.day) : "Escolha um dia"}</h3>
        {value && slots.length === 0 && <p className="muted">Este dia não tem mais horários livres.</p>}
        {!value && <p className="muted">Os dias em destaque têm horários livres.</p>}
        {periods.map(
          (period) =>
            period.slots.length > 0 && (
              <div key={period.title} className="stack tight">
                <b>{period.title}</b>
                <div className={styles.times}>
                  {period.slots.map((start, order) => (
                    <button
                      key={`${value?.day}-${start}`}
                      style={{ "--order": order } as CSSProperties}
                      type="button"
                      aria-pressed={value?.start === start}
                      onClick={() => onChange({ day: value!.day, start })}
                    >
                      {formatTime(start)}
                    </button>
                  ))}
                </div>
              </div>
            ),
        )}
        <small>Horário de Brasília</small>
      </div>
    </div>
  );
}
