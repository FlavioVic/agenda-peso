import type { Instant, Minutes } from "@/application/contracts";
import { slotAt } from "@/domain/scheduling/time";

const MINUTE = 60_000;

/** Para cima: dizer 10h45 quando a trava solta 10h45min30 faria a pessoa tentar à toa. */
export const minuteAfter = (instant: Instant | null | undefined): Minutes | null =>
  instant ? slotAt(new Date(Math.ceil(Date.parse(instant) / MINUTE) * MINUTE).toISOString()).start : null;
