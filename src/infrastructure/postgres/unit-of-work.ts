import { sql } from "drizzle-orm";
import type { Cipher, Repositories, UnitOfWork } from "@/application/ports";
import { isFailure } from "@/domain/result";
import type { Database, Transaction } from "./client";
import { withoutValues } from "./errors";
import { createRepositories } from "./repositories";

/** O `postgres` só desfaz a transação quando algo é lançado. A recusa viaja aqui dentro e volta como valor. */
class Undo {
  constructor(readonly value: unknown) {}
}

/** Tudo o que passa por aqui é de um profissional só. */
export function createUnitOfWork(
  db: Database,
  { professionalId, cipher }: { professionalId: string; cipher: Cipher },
): UnitOfWork {
  async function transact<T>(
    work: (repositories: Repositories) => Promise<T>,
    prepare?: (tx: Transaction) => Promise<unknown>,
  ): Promise<T> {
    try {
      return await db.transaction(async (tx) => {
        await prepare?.(tx);
        const value = await work(createRepositories({ tx, professionalId, cipher }));
        if (isFailure(value)) throw new Undo(value);
        return value;
      });
    } catch (error) {
      if (error instanceof Undo) return error.value as T;
      throw withoutValues(error);
    }
  }

  return {
    run: (work) => transact(work),
    // A trava vem antes de tudo e só se solta no fim da transação: cada comando de `work` já lê a agenda que o
    // anterior deixou.
    changeAgenda: (work) =>
      transact(work, (tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${professionalId}, 0))`)),
  };
}
