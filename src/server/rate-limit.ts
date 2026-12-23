import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { db } from "./db/client";
import { rateLimits } from "./db/schema";

export interface Limit {
  max: number;
  windowSeconds: number;
}

/**
 * Conta uma tentativa e diz se ela ainda está dentro do limite. Fica no Postgres para valer em
 * todas as instâncias do servidor. A chave é guardada como hash, porque pode conter um IP.
 */
export async function withinLimit(key: string, limit: Limit, now = new Date()): Promise<boolean> {
  const hashed = createHash("sha256").update(key).digest("hex");
  const at = now.toISOString();
  const resetsAt = new Date(now.getTime() + limit.windowSeconds * 1000);
  const [row] = await db()
    .insert(rateLimits)
    .values({ key: hashed, hits: 1, resetsAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        hits: sql`case when ${rateLimits.resetsAt} <= ${at}::timestamptz then 1 else ${rateLimits.hits} + 1 end`,
        resetsAt: sql`case when ${rateLimits.resetsAt} <= ${at}::timestamptz then excluded.resets_at else ${rateLimits.resetsAt} end`,
      },
    })
    .returning({ hits: rateLimits.hits });
  // Limpeza oportunista: só quando nasce uma janela nova, para não custar em toda tentativa.
  if (row!.hits === 1) await db().delete(rateLimits).where(lt(rateLimits.resetsAt, now));
  return row!.hits <= limit.max;
}
