import type { BlockInput, Day, DayAgenda, Minutes, Slot } from "@/application/contracts";
import { checkBlock } from "@/domain/scheduling/rules";
import { addDays, DAY_MINUTES } from "@/domain/scheduling/time";
import type { Period } from "@/domain/scheduling/types";
import { type DateParts, dayOf } from "@/features/ui/date-parts";

export type Quick = "afternoon" | "tomorrow" | "other";

export interface BlockDraft {
  quick: Quick | null;
  from: DateParts;
  to: DateParts;
  isWholeDay: boolean;
  start: Minutes | null;
  end: Minutes | null;
  reason: string;
}

const NOON: Minutes = 12 * 60;
const EVENING: Minutes = 18 * 60;
const WHOLE_DAY: Period = { start: 0, end: DAY_MINUTES };

/** Do meio-dia, ou de agora, até ele fechar. Nulo quando a tarde de hoje já acabou. */
export function afternoonOf(now: Slot, today: DayAgenda | undefined): Period | null {
  const start = Math.max(NOON, now.start);
  const end = Math.max(EVENING, ...(today?.hours ?? []).map((period) => period.end));
  return start < end ? { start, end } : null;
}

/** O que está escrito, como o servidor quer. Nulo enquanto falta alguma coisa ou o fim vem antes do começo. */
export function readBlock(draft: BlockDraft, now: Slot, today: DayAgenda | undefined): BlockInput | null {
  const { quick, from, to, isWholeDay, start, end, reason } = draft;
  const rest = { reason: reason.trim(), keepAppointments: false };
  if (quick === null) return null;
  if (quick === "afternoon") {
    const period = afternoonOf(now, today);
    return period && { fromDay: now.day, toDay: now.day, ...period, ...rest };
  }
  if (quick === "tomorrow") {
    const tomorrow: Day = addDays(now.day, 1);
    return { fromDay: tomorrow, toDay: tomorrow, ...WHOLE_DAY, ...rest };
  }
  const [fromDay, toDay] = [dayOf(from), dayOf(to)];
  const period = isWholeDay ? WHOLE_DAY : start !== null && end !== null ? { start, end } : null;
  if (!fromDay || !toDay || !period) return null;
  const block = { fromDay, toDay, ...period, ...rest };
  return checkBlock(block) ? block : null;
}

/** Está tudo escrito e mesmo assim não vale: é hora de dizer o que há de errado. */
export function isBackwards({ quick, from, to, isWholeDay, start, end }: BlockDraft): boolean {
  if (quick !== "other") return false;
  const [fromDay, toDay] = [dayOf(from), dayOf(to)];
  const isDone = fromDay !== null && toDay !== null && (isWholeDay || (start !== null && end !== null));
  if (!isDone) return false;
  const period = isWholeDay ? WHOLE_DAY : { start: start!, end: end! };
  return !checkBlock({ fromDay, toDay, ...period });
}
