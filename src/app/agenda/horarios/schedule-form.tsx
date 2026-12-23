"use client";

import { type FormEvent, useState } from "react";
import type { Interval, Rules } from "@/domain/scheduling/availability";
import { useSubmit } from "@/components/use-submit";
import { formatDuration, formatTime, parseTime, WEEKDAYS } from "@/domain/scheduling/time";
import { updateSchedule } from "../actions";
import styles from "../agenda.module.css";

interface TimeRange {
  start: string;
  end: string;
}

interface WeekdayState {
  weekday: number;
  open: boolean;
  periods: [TimeRange, TimeRange];
}

const PERIOD_NAMES = ["primeiro período", "segundo período"];
const DEFAULT_PERIODS: [TimeRange, TimeRange] = [
  { start: "08:00", end: "12:00" },
  { start: "13:30", end: "18:00" },
];

const RULE_OPTIONS = {
  bufferMinutes: { label: "Intervalo entre consultas", values: [0, 5, 10, 15, 30], zero: "Sem intervalo" },
  minNoticeMinutes: { label: "Antecedência mínima para marcar", values: [0, 120, 720, 1440, 2880], zero: "Nenhuma" },
  changeNoticeMinutes: { label: "Paciente pode remarcar ou cancelar até", values: [0, 120, 720, 1440, 2880], zero: "A hora da consulta" },
} as const;
const DURATIONS = [20, 30, 40, 45, 50, 60, 75, 90];
const HORIZONS = [30, 60, 90];

const toRange = (period?: Interval): TimeRange =>
  period ? { start: formatTime(period.start), end: formatTime(period.end) } : { start: "", end: "" };

function initialWeek(hours: Rules["hours"]): WeekdayState[] {
  return [1, 2, 3, 4, 5, 6, 0].map((weekday) => {
    const periods = hours[weekday];
    return { weekday, open: !!periods, periods: periods ? [toRange(periods[0]), toRange(periods[1])] : DEFAULT_PERIODS };
  });
}

/** Troca os textos por minutos, ou devolve qual dia está incompleto. */
function readWeek(week: WeekdayState[]): { hours: { weekday: number; periods: Interval[] }[] } | { error: string } {
  const hours = [];
  for (const { weekday, open, periods } of week) {
    const filled = open ? periods.filter((period) => period.start || period.end) : [];
    const parsed = filled.map((period) => ({ start: parseTime(period.start), end: parseTime(period.end) }));
    if ((open && filled.length === 0) || parsed.some(({ start, end }) => start === null || end === null)) {
      return { error: `${WEEKDAYS[weekday]}: falta preencher um horário. Nada foi salvo.` };
    }
    if (parsed.some(({ start, end }) => start! >= end!) || (parsed[1] && parsed[1].start! < parsed[0]!.end!)) {
      return { error: `${WEEKDAYS[weekday]}: os horários estão fora de ordem. Nada foi salvo.` };
    }
    hours.push({ weekday, periods: parsed as Interval[] });
  }
  return { hours };
}

interface Props {
  rules: Rules;
  services: { id: string; name: string; durationMinutes: number }[];
}

export function ScheduleForm({ rules, services }: Props) {
  const [week, setWeek] = useState(() => initialWeek(rules.hours));
  const [durations, setDurations] = useState(() => Object.fromEntries(services.map((item) => [item.id, item.durationMinutes])));
  const [limits, setLimits] = useState(() => {
    const { hours: _hours, ...rest } = rules;
    return rest;
  });
  const [status, setStatus] = useState<{ error?: string; saved?: boolean }>({});
  const { pending, failure, submit: send } = useSubmit();

  const updateDay = (weekday: number, change: Partial<WeekdayState>) =>
    setWeek(week.map((item) => (item.weekday === weekday ? { ...item, ...change } : item)));

  function updatePeriod(item: WeekdayState, index: 0 | 1, change: Partial<TimeRange>) {
    const periods: WeekdayState["periods"] = [...item.periods];
    periods[index] = { ...periods[index], ...change };
    updateDay(item.weekday, { periods });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const read = readWeek(week);
    if ("error" in read) return setStatus({ error: read.error });
    send(async () => {
      const error = await updateSchedule({ hours: read.hours, durations, ...limits });
      setStatus(error ? { error } : { saved: true });
    });
  }

  return (
    <form className="stack" onSubmit={submit} onChange={() => setStatus({})}>
      <div className={styles.split}>
        <section className="stack">
          <ul className={styles.list}>
            {week.map((item) => (
              <li key={item.weekday} className={styles.weekdayRow}>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={item.open}
                    onChange={(event) => updateDay(item.weekday, { open: event.target.checked })}
                  />
                  <b>{WEEKDAYS[item.weekday]}</b>
                </label>
                {([0, 1] as const).map((index) => (
                  <div key={index} className={styles.period}>
                    {(["start", "end"] as const).map((edge) => (
                      <input
                        key={edge}
                        type="time"
                        disabled={!item.open}
                        aria-label={`${WEEKDAYS[item.weekday]}, ${PERIOD_NAMES[index]}, ${edge === "start" ? "início" : "fim"}`}
                        value={item.periods[index][edge]}
                        onChange={(event) => updatePeriod(item, index, { [edge]: event.target.value })}
                      />
                    ))}
                  </div>
                ))}
              </li>
            ))}
          </ul>
          <p className="muted">Para atender em um só período, apague os dois horários do outro.</p>
        </section>
        <section className="stack">
          <h3>Duração das consultas</h3>
          {services.map((service) => (
            <label key={service.id}>
              {service.name}
              <select
                value={durations[service.id]}
                onChange={(event) => setDurations({ ...durations, [service.id]: Number(event.target.value) })}
              >
                {DURATIONS.map((value) => (
                  <option key={value} value={value}>
                    {value} minutos
                  </option>
                ))}
              </select>
            </label>
          ))}
          <h3>Regras</h3>
          {(Object.keys(RULE_OPTIONS) as (keyof typeof RULE_OPTIONS)[]).map((key) => (
            <label key={key}>
              {RULE_OPTIONS[key].label}
              <select value={limits[key]} onChange={(event) => setLimits({ ...limits, [key]: Number(event.target.value) })}>
                {RULE_OPTIONS[key].values.map((value) => (
                  <option key={value} value={value}>
                    {value === 0 ? RULE_OPTIONS[key].zero : `${formatDuration(value)}${key === "changeNoticeMinutes" ? " antes" : ""}`}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Agenda aberta para os próximos
            <select value={limits.horizonDays} onChange={(event) => setLimits({ ...limits, horizonDays: Number(event.target.value) })}>
              {HORIZONS.map((value) => (
                <option key={value} value={value}>
                  {value} dias
                </option>
              ))}
            </select>
          </label>
        </section>
      </div>
      <p className="error" role="alert">
        {failure || status.error}
      </p>
      <div className="row">
        <button className="primary" disabled={pending}>
          Salvar horários
        </button>
        <span role="status">{status.saved && "Salvo."}</span>
      </div>
    </form>
  );
}
