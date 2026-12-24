import { fail, ok, type Result } from "../result";
import { overlaps } from "./periods";
import { DAY_MINUTES, isDay } from "./time";
import { type AgendaRules, type Block, type Period, VISIT_KINDS } from "./types";

const isWhole = (value: number, min: number, max: number) => Number.isInteger(value) && min <= value && value <= max;

export const isPeriod = ({ start, end }: Period) =>
  isWhole(start, 0, DAY_MINUTES) && isWhole(end, 0, DAY_MINUTES) && start < end;

export const checkBlock = (block: Pick<Block, "fromDay" | "toDay" | "start" | "end">) =>
  isDay(block.fromDay) && isDay(block.toDay) && block.fromDay <= block.toDay && isPeriod(block);

/** Quanto cada número pode ser. Sem teto, um zero a mais trancaria a agenda ou a abriria por um século. */
const LIMITS = {
  bufferMinutes: [0, 240],
  noticeMinutes: [0, 30 * DAY_MINUTES],
  changeNoticeMinutes: [0, 30 * DAY_MINUTES],
  horizonDays: [1, 366],
} as const;

/** O primeiro campo com problema, pelo caminho dentro das regras: "weekHours.1.0" é o primeiro período da segunda. */
function findProblem(rules: AgendaRules): string | null {
  if (rules.weekHours.length !== 7) return "weekHours";
  for (const [weekday, periods] of rules.weekHours.entries()) {
    const wrong = periods.findIndex(
      (period, index) => !isPeriod(period) || periods.slice(0, index).some((other) => overlaps(other, period)),
    );
    if (wrong >= 0) return `weekHours.${weekday}.${wrong}`;
  }
  for (const kind of VISIT_KINDS) {
    const { durationMinutes, modes } = rules.kinds[kind];
    if (!isWhole(durationMinutes, 5, 480)) return `kinds.${kind}.durationMinutes`;
    if (modes.length === 0) return `kinds.${kind}.modes`;
  }
  const fields = Object.keys(LIMITS) as (keyof typeof LIMITS)[];
  return fields.find((field) => !isWhole(rules[field], LIMITS[field][0], LIMITS[field][1])) ?? null;
}

export function checkRules(rules: AgendaRules): Result<AgendaRules, "invalid"> {
  const fieldId = findProblem(rules);
  return fieldId ? fail("invalid", { fieldId }) : ok(rules);
}
