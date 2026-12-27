import { sql } from "drizzle-orm";
import { drizzle, type PostgresJsDatabase, type PostgresJsTransaction } from "drizzle-orm/postgres-js";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import postgres from "postgres";

type NoSchema = Record<string, never>;
export type Database = PostgresJsDatabase<NoSchema> & { $client: postgres.Sql };
export type Transaction = PostgresJsTransaction<NoSchema, ExtractTablesWithRelations<NoSchema>>;

export interface DatabaseOptions {
  /** Conexões abertas ao mesmo tempo. */
  max?: number;
  /** Só para quem atende visita. Migração e troca de chave numa tabela grande passam de 15 segundos. */
  hasTimeLimit?: boolean;
  /** Recebe cada comando e os valores dele. Só para teste: os valores são dados de pacientes. */
  onQuery?: (query: string, params: unknown[]) => void;
}

/** Quem abre fecha, com `db.$client.end()`. */
export function openDatabase(url: string, { max = 10, hasTimeLimit = true, onQuery }: DatabaseOptions = {}): Database {
  const client = postgres(url, {
    max,
    // O banco voltou, "Tentar de novo" tem de funcionar. O padrão chega a 20 segundos recusando sem nem tentar.
    backoff: (retries) => Math.min(3 ** retries / 100, 1),
    connection: {
      TimeZone: "UTC",
      // Uma transação esquecida seguraria a trava da agenda, e ninguém mais marcaria consulta.
      statement_timeout: hasTimeLimit ? 15_000 : 0,
      idle_in_transaction_session_timeout: 15_000,
      // O padrão do Postgres supõe disco girando. Em SSD, com ele, a fila de avisos varre a agenda inteira.
      random_page_cost: 1.1,
    },
    onnotice: () => {},
  });
  return drizzle({ client, ...(onQuery && { logger: { logQuery: onQuery } }) });
}

/** Parado por mais que isto, o banco da hospedagem pode ter dormido e soltado as conexões. */
const NAP = 10_000;
const ATTEMPTS = 3;

/**
 * Servidor que congela entre visitas acorda com conexões mortas na mão, e a primeira pessoa veria um erro. Antes de
 * trabalhar, uma consulta à toa descobre isso: repetir a consulta à toa não repete marcação de ninguém.
 */
export function createWaker(db: Database, now: () => number = Date.now): () => Promise<void> {
  let usedAt = now();
  let waking: Promise<void> | null = null;

  const knock = async () => {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await db.execute(sql`select 1`);
        return;
      } catch (error) {
        if (attempt === ATTEMPTS) throw error;
        // Se uma morreu, as outras também: um toque em cada uma, ao mesmo tempo, troca todas.
        await Promise.allSettled(Array.from({ length: db.$client.options.max }, () => db.execute(sql`select 1`)));
      }
    }
  };

  return async () => {
    const slept = now() - usedAt > NAP;
    usedAt = now();
    // Quem chega junto espera a mesma resposta, em vez de pegar outra conexão morta.
    if (slept) waking ??= knock().finally(() => (waking = null));
    if (waking) await waking;
  };
}
