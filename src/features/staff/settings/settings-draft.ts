import type { SettingsInput } from "@/application/contracts";
import { listed, atClock, clock } from "@/content/format";
import { settings as words } from "@/content/settings";
import { isSame } from "@/domain/same";
import { DAY_MINUTES } from "@/domain/scheduling/time";
import type { Minutes, Period, Practice } from "@/domain/scheduling/types";

/** Uma ponta fica nula enquanto o que está escrito não é uma hora. */
export interface DraftPeriod {
  /** Para o que foi digitado não pular de linha quando a de cima sai. */
  id: number;
  start: Minutes | null;
  end: Minutes | null;
}

export type PracticeDraft = Record<keyof Practice, string>;

export interface SettingsDraft {
  weekHours: DraftPeriod[][];
  rules: Omit<SettingsInput["rules"], "weekHours">;
  practice: PracticeDraft;
}

export function draftOf({ rules: { weekHours, ...rules }, practice }: SettingsInput): SettingsDraft {
  return {
    weekHours: weekHours.map((periods) => periods.map((period, id) => ({ id, ...period }))),
    rules,
    practice: {
      ...practice,
      address: practice.address ?? "",
      meetingUrl: practice.meetingUrl ?? "",
      phone: practice.phone ?? "",
    },
  };
}

/** Nenhuma regra aceita hora negativa: ponta sem hora volta recusada no período dela, e não some. */
const UNREAD = -1;

export function inputOf({ weekHours, rules, practice }: SettingsDraft): SettingsInput {
  return {
    rules: {
      weekHours: weekHours.map((periods) =>
        periods.map(({ start, end }) => ({ start: start ?? UNREAD, end: end ?? UNREAD })),
      ),
      ...rules,
    },
    practice: {
      ...practice,
      address: practice.address.trim() || null,
      meetingUrl: practice.meetingUrl.trim() || null,
      phone: practice.phone || null,
    },
  };
}

/**
 * Outra janela salvou primeiro: o que a pessoa mexeu aqui entra por cima, e o resto é o de lá. Cada dia da semana conta
 * como um ajuste só, porque período de um com período do outro não faz expediente de ninguém.
 */
export const mergeSettings = (base: SettingsInput, mine: SettingsInput, theirs: SettingsInput): SettingsInput => ({
  rules: {
    ...merge(base.rules, mine.rules, theirs.rules),
    weekHours: theirs.rules.weekHours.map((day, index) =>
      merge(base.rules.weekHours[index], mine.rules.weekHours[index], day)!,
    ),
  },
  practice: merge(base.practice, mine.practice, theirs.practice),
});

function merge<Part>(base: Part, mine: Part, theirs: Part): Part {
  if (isSame(base, mine)) return theirs;
  if (!isRecord(base) || !isRecord(mine) || !isRecord(theirs)) return mine;
  return Object.fromEntries(
    Object.keys(theirs).map((name) => [name, merge(base[name], mine[name], theirs[name])]),
  ) as Part;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const FIRST_PERIOD: Period = { start: 480, end: 720 };
const PAUSE = 60;
const USUAL_LENGTH = 240;

/** O período que "Outro período" traz pronto: uma hora depois do último, com o tamanho de uma tarde. */
export function nextPeriod(periods: readonly DraftPeriod[]): DraftPeriod {
  const id = Math.max(-1, ...periods.map((period) => period.id)) + 1;
  if (periods.length === 0) return { id, ...FIRST_PERIOD };
  const start = Math.max(...periods.map(({ end }) => end ?? DAY_MINUTES)) + PAUSE;
  if (start >= DAY_MINUTES) return { id, start: null, end: null };
  return { id, start, end: Math.min(start + USUAL_LENGTH, DAY_MINUTES) };
}

/** "8h às 12h e 13h às 18h", na ordem do dia mesmo que tenha sido digitado fora dela. */
export function readHours(periods: readonly DraftPeriod[]): string {
  if (periods.length === 0) return words.hours.closed;
  const hour = (at: Minutes | null, say: (minutes: Minutes) => string) => (at === null ? "?" : say(at));
  return listed(
    [...periods]
      .sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
      .map(({ start, end }) => `${hour(start, clock)} ${hour(end, atClock)}`),
  );
}

/** As escolhas prontas mais a que já vale, quando ela não é uma das prontas. */
export const withCurrent = (ready: readonly number[], current: number) =>
  [...new Set([...ready, current])].sort((a, b) => a - b);

/** "weekHours.1.0" mora na linha "weekHours.1"; "kinds.first.modes", em "kinds.first". Campo solto não tem linha. */
export function lineOf(fieldId: string): string | null {
  const [name, index] = fieldId.split(".");
  if (name === "weekHours" || name === "kinds") return `${name}.${index}`;
  return name !== undefined && name in words.practice.fields ? null : fieldId;
}

export function sayInvalid(fieldId: string): string {
  const parts = fieldId.split(".");
  if (parts[0] === "weekHours") return words.invalid.weekHours;
  const last = parts.at(-1) ?? "";
  return last in words.invalid ? words.invalid[last as keyof typeof words.invalid] : words.invalid.practice;
}
