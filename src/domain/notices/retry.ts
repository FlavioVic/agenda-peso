import { addMinutes } from "../scheduling/time";
import type { Instant, Minutes } from "../scheduling/types";

/** Depois de cada falha. Soma menos de 3 h, porque o aviso fala de hoje ou de amanhã. */
const WAITS: Minutes[] = [1, 5, 30, 120];

export const MAX_ATTEMPTS = WAITS.length + 1;

/** `attempts` conta a que acabou de falhar. Nulo é desistir. */
export function retryAt(attempts: number, now: Instant): Instant | null {
  const wait = WAITS[attempts - 1];
  return wait === undefined ? null : addMinutes(now, wait);
}
