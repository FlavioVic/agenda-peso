import type { Clock, Limit, RateDecision, RateLimiter } from "@/application/ports";
import type { Instant } from "@/domain/scheduling/types";
import type { TextSlot } from "./text-slot";

type Windows = Record<string, { hits: number; endsAt: Instant }>;

/**
 * Janela fixa, que começa na primeira tentativa. Tentativa recusada não soma: senão uma recusa ao mesmo tempo que
 * um acerto deixaria a conta travada antes da hora. Fica fora da fila das transações e não espera por nada,
 * então dá para chamar de dentro de uma.
 */
export function createMemoryRateLimiter(slot: TextSlot, clock: Clock): RateLimiter {
  const current = (): Windows => {
    const windows: Windows = JSON.parse(slot.read() ?? "{}");
    const now = clock.now();
    return Object.fromEntries(Object.entries(windows).filter(([, { endsAt }]) => endsAt > now));
  };
  const decide = (windows: Windows, key: string, { max }: Limit): RateDecision => {
    const open = windows[key];
    return open && open.hits >= max ? { allowed: false, retryAt: open.endsAt } : { allowed: true };
  };
  const windowEnd = ({ windowSeconds }: Limit) =>
    new Date(Date.parse(clock.now()) + windowSeconds * 1000).toISOString();

  return {
    async hit(key, limit) {
      const windows = current();
      const decision = decide(windows, key, limit);
      if (!decision.allowed) return decision;
      const { hits, endsAt } = windows[key] ?? { hits: 0, endsAt: windowEnd(limit) };
      slot.write(JSON.stringify({ ...windows, [key]: { hits: hits + 1, endsAt } }));
      return decision;
    },
    check: async (key, limit) => decide(current(), key, limit),
    async release(key) {
      const windows = current();
      const open = windows[key];
      if (!open) return;
      open.hits = Math.max(0, open.hits - 1);
      slot.write(JSON.stringify(windows));
    },
  };
}
