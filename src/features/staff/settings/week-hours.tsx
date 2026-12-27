"use client";

import { settings } from "@/content/settings";
import { Button, HourField } from "@/features/ui";
import styles from "./settings.module.css";
import { type DraftPeriod, nextPeriod, readHours } from "./settings-draft";
import { SettingLine } from "./setting-line";
import type { SettingsState } from "./use-settings";

const words = settings.hours;
/** A semana de trabalho começa na segunda; a lista das regras, no domingo. */
const WEEK = [1, 2, 3, 4, 5, 6, 0];

export function WeekHours({ state }: { state: SettingsState }) {
  const setDay = (weekday: number, periods: DraftPeriod[]) =>
    state.change((before) => ({
      ...before,
      weekHours: before.weekHours.map((other, index) => (index === weekday ? periods : other)),
    }));

  return WEEK.map((weekday) => {
    const line = `weekHours.${weekday}`;
    const periods = state.draft.weekHours[weekday] ?? [];
    return (
      <SettingLine
        key={line}
        label={words.weekdays[weekday] ?? ""}
        value={readHours(periods)}
        isOpen={state.openLine === line}
        onToggle={() => state.toggleLine(line)}
      >
        {periods.map((period, index) => (
          <PeriodFields
            key={period.id}
            period={period}
            isOnly={periods.length === 1}
            problem={state.problemAt(`${line}.${index}`)}
            onChange={(next) =>
              setDay(
                weekday,
                periods.map((other) => (other.id === period.id ? next : other)),
              )
            }
            onRemove={() =>
              setDay(
                weekday,
                periods.filter(({ id }) => id !== period.id),
              )
            }
          />
        ))}
        <Button look="quiet" onClick={() => setDay(weekday, [...periods, nextPeriod(periods)])}>
          {periods.length === 0 ? words.openDay : words.add}
        </Button>
      </SettingLine>
    );
  });
}

interface PeriodFieldsProps {
  period: DraftPeriod;
  /** Tirar o único é não atender no dia, e o botão diz isso. */
  isOnly: boolean;
  problem: string | null;
  onChange: (period: DraftPeriod) => void;
  onRemove: () => void;
}

function PeriodFields({ period, isOnly, problem, onChange, onRemove }: PeriodFieldsProps) {
  return (
    <div className={styles.period}>
      <HourField
        label={words.start}
        value={period.start}
        problem={problem}
        onChange={(start) => onChange({ ...period, start })}
      />
      <HourField label={words.end} value={period.end} onChange={(end) => onChange({ ...period, end })} />
      <Button
        look="text"
        // Dois períodos no mesmo dia, dois botões iguais: quem ouve precisa saber qual sai.
        aria-label={isOnly ? undefined : `${words.remove}, ${readHours([period])}`}
        onClick={(event) => {
          // O botão some junto com o período: o foco volta para o dia.
          event.currentTarget.closest("[data-line]")?.querySelector("button")?.focus();
          onRemove();
        }}
      >
        {isOnly ? words.closed : words.remove}
      </Button>
    </div>
  );
}
