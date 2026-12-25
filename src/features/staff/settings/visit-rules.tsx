"use client";

import { modeNames } from "@/content/booking";
import { duration, listed } from "@/content/format";
import { settings } from "@/content/settings";
import { type KindRules, MODES, VISIT_KINDS, type VisitKind } from "@/domain/scheduling/types";
import { ChooseMany, ChooseOne, Switch } from "@/features/ui";
import styles from "./settings.module.css";
import { type SettingsDraft, withCurrent } from "./settings-draft";
import { SettingLine } from "./setting-line";
import type { SettingsState } from "./use-settings";

const words = settings.visits;
const HOUR = 60;
const DAY = 24 * HOUR;

const LENGTHS = [20, 30, 40, 45, 50, 60, 75, 90, 120];

type NumberRule = "bufferMinutes" | "noticeMinutes" | "changeNoticeMinutes" | "horizonDays";
const NUMBERS: { rule: NumberRule; label: string; ready: number[]; say: (value: number) => string; hint?: string }[] = [
  { rule: "bufferMinutes", label: words.buffer, ready: [0, 5, 10, 15, 20, 30], say: words.minutes },
  {
    rule: "noticeMinutes",
    label: words.notice,
    ready: [HOUR, 2 * HOUR, 4 * HOUR, 12 * HOUR, DAY, 2 * DAY, 3 * DAY],
    say: duration,
    hint: words.noticeHint,
  },
  {
    rule: "changeNoticeMinutes",
    label: words.changeNotice,
    ready: [2 * HOUR, 4 * HOUR, 12 * HOUR, DAY, 2 * DAY],
    say: duration,
    hint: words.changeNoticeHint,
  },
  { rule: "horizonDays", label: words.horizon, ready: [15, 30, 60, 90, 180], say: words.horizonDays },
];

export function VisitRules({ state }: { state: SettingsState }) {
  const { rules } = state.draft;
  const setRules = (next: Partial<SettingsDraft["rules"]>) =>
    state.change((before) => ({ ...before, rules: { ...before.rules, ...next } }));

  return (
    <>
      {VISIT_KINDS.map((kind) => (
        <KindLine
          key={kind}
          kind={kind}
          state={state}
          onChange={(next) => setRules({ kinds: { ...rules.kinds, [kind]: next } })}
        />
      ))}
      {NUMBERS.map(({ rule, label, ready, say, hint }) => (
        <SettingLine
          key={rule}
          label={label}
          value={say(rules[rule])}
          isOpen={state.openLine === rule}
          onToggle={() => state.toggleLine(rule)}
        >
          {hint && <p className={styles.soft}>{hint}</p>}
          <ChooseNumber
            legend={label}
            ready={ready}
            say={say}
            value={rules[rule]}
            problem={state.problemAt(rule)}
            onChange={(value) => setRules({ [rule]: value })}
          />
        </SettingLine>
      ))}
      <div className={styles.holidays}>
        <Switch
          label={words.holidays}
          isOn={rules.closesOnHolidays}
          onChange={(closesOnHolidays) => setRules({ closesOnHolidays })}
        />
      </div>
    </>
  );
}

interface KindLineProps {
  kind: VisitKind;
  state: SettingsState;
  onChange: (rules: KindRules) => void;
}

function KindLine({ kind, state, onChange }: KindLineProps) {
  const line = `kinds.${kind}`;
  const rules = state.draft.rules.kinds[kind];
  const modes = MODES.filter((mode) => rules.modes.includes(mode));
  return (
    <SettingLine
      label={words.kinds[kind]}
      value={[duration(rules.durationMinutes), listed(modes.map((mode) => modeNames[mode].toLowerCase()))].join(", ")}
      isOpen={state.openLine === line}
      onToggle={() => state.toggleLine(line)}
    >
      <ChooseNumber
        legend={words.duration}
        showLegend
        ready={LENGTHS}
        say={duration}
        value={rules.durationMinutes}
        problem={state.problemAt(`${line}.durationMinutes`)}
        onChange={(durationMinutes) => onChange({ ...rules, durationMinutes })}
      />
      <ChooseMany
        legend={words.modes}
        showLegend
        layout="row"
        options={MODES.map((id) => ({ id, label: modeNames[id] }))}
        values={modes}
        problem={state.problemAt(`${line}.modes`)}
        onToggle={(mode) =>
          onChange({ ...rules, modes: MODES.filter((other) => rules.modes.includes(other) !== (other === mode)) })
        }
      />
    </SettingLine>
  );
}

interface ChooseNumberProps {
  legend: string;
  showLegend?: boolean;
  ready: readonly number[];
  say: (value: number) => string;
  value: number;
  problem: string | null;
  onChange: (value: number) => void;
}

function ChooseNumber({ ready, say, value, onChange, ...choice }: ChooseNumberProps) {
  return (
    <ChooseOne
      {...choice}
      layout="row"
      options={withCurrent(ready, value).map((option) => ({ id: String(option), label: say(option) }))}
      value={String(value)}
      onChange={(id) => onChange(Number(id))}
    />
  );
}
