import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

// Em desenvolvimento o Next recarrega os módulos; o global evita abrir uma conexão a cada recarga.
const shared = globalThis as { sqlClient?: postgres.Sql };

function connect(): Database {
  shared.sqlClient ??= postgres(env("DATABASE_URL"), { max: 10, onnotice: () => {} });
  return drizzle(shared.sqlClient, { schema });
}

let instance: Database | undefined;
export const db = () => (instance ??= connect());

export async function closeDatabase() {
  await shared.sqlClient?.end();
  shared.sqlClient = undefined;
  instance = undefined;
}
