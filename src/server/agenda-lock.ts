import { sql } from "drizzle-orm";
import { db } from "./db/client";
import type { Executor } from "./db/queries";

const AGENDA_LOCK = 7401;

/**
 * Põe em fila tudo o que muda a agenda: consultas, bloqueios e horários. Assim, quem confere as
 * regras e depois grava nunca decide com base em uma agenda que mudou no meio do caminho.
 */
export function withAgendaLock<T>(work: (tx: Executor) => Promise<T>): Promise<T> {
  return db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${AGENDA_LOCK})`);
    return work(tx);
  });
}
