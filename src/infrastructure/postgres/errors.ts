import { DrizzleQueryError } from "drizzle-orm/errors";
import postgres from "postgres";

export const UNIQUE_VIOLATION = "23505";
export const EXCLUSION_VIOLATION = "23P01";
export const DEADLOCK = "40P01";

/**
 * O que sai daqui quando o Postgres recusa um comando. O erro original traz os valores na mensagem, no `detail`
 * e no `cause`, e nome, telefone e resposta não podem parar no registro do servidor.
 */
export class DatabaseError extends Error {
  override readonly name = "DatabaseError";
  constructor(
    readonly code: string,
    readonly constraint: string | undefined,
  ) {
    super(`O banco recusou o comando: ${[code, constraint].filter(Boolean).join(", ")}`);
  }
}

const source = (error: unknown) => (error instanceof DrizzleQueryError ? error.cause : error);

export function violates(error: unknown, code: string): boolean {
  const original = source(error);
  return original instanceof postgres.PostgresError && original.code === code;
}

export function withoutValues(error: unknown): unknown {
  const original = source(error);
  return original instanceof postgres.PostgresError
    ? new DatabaseError(original.code, original.constraint_name)
    : original;
}
