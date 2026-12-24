import { and, eq, gt, sql } from "drizzle-orm";
import type { Clock, RateLimiter } from "@/application/ports";
import { addMinutes } from "@/domain/scheduling/time";
import { type Database, rateLimits } from "@/infrastructure/postgres";
import { keyedHash } from "./keyed-hash";

const { hits, resetsAt } = rateLimits;

/**
 * Janela fixa, que começa na primeira tentativa. Fica no Postgres para valer em todos os servidores, e fora das
 * transações dos casos de uso, porque o erro precisa ficar contado mesmo quando o resto se desfaz.
 */
export function createPostgresRateLimiter(
  db: Database,
  { clock, lookupKey }: { clock: Clock; lookupKey: Buffer },
): RateLimiter {
  const hashed = (key: string) => keyedHash(lookupKey, "rate", key).toString("hex");
  const openWindow = async (key: string) => {
    const [row] = await db
      .select({ hits, resetsAt })
      .from(rateLimits)
      .where(and(eq(rateLimits.key, key), gt(resetsAt, clock.now())));
    return row;
  };

  return {
    async hit(text, { max, windowSeconds }) {
      const key = hashed(text);
      const now = clock.now();
      const isOver = sql`${resetsAt} <= ${now}::timestamptz`;
      // Um comando só: duas tentativas juntas disputam a mesma linha e contam duas. A recusada não mexe em nada,
      // senão insistir durante a trava somaria erros que ninguém conferiu.
      const [counted] = await db
        .insert(rateLimits)
        .values({ key, hits: 1, resetsAt: addMinutes(now, windowSeconds / 60) })
        .onConflictDoUpdate({
          target: rateLimits.key,
          set: {
            hits: sql`case when ${isOver} then 1 else ${hits} + 1 end`,
            resetsAt: sql`case when ${isOver} then excluded.resets_at else ${resetsAt} end`,
          },
          setWhere: sql`${isOver} or ${hits} < ${max}`,
        })
        .returning({ hits });
      if (counted) return { allowed: true };
      const window = await openWindow(key);
      return { allowed: false, retryAt: window?.resetsAt ?? now };
    },

    async check(text, { max }) {
      const window = await openWindow(hashed(text));
      return window && window.hits >= max ? { allowed: false, retryAt: window.resetsAt } : { allowed: true };
    },

    async release(text) {
      await db
        .update(rateLimits)
        .set({ hits: sql`${hits} - 1` })
        .where(and(eq(rateLimits.key, hashed(text)), gt(resetsAt, clock.now()), gt(hits, 0)));
    },
  };
}
