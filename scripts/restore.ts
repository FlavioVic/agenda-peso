/**
 * Volta uma cópia de segurança para um banco vazio:
 *
 *   npm run db:restore -- <arquivo>
 *
 * `DATABASE_OWNER_URL` e `DATABASE_URL` são as do banco novo. Banco com tabela é recusado: a cópia nunca passa por cima
 * do que já existe. Depois, as migrações que ela ainda não tinha são aplicadas. Quem foi apagado desde o dia da cópia
 * volta com ela: apague de novo.
 */
import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { migrateDatabase } from "@/infrastructure/postgres/migrate";
import { BackupError, openBackup, parseBackupKey } from "./backup-file";
import { requireEnvironment } from "./environment";
import { asOwner, refuse } from "./practice";
import { runPostgresTool } from "./postgres-tool";

async function restore(path: string) {
  const owner = requireEnvironment("DATABASE_OWNER_URL");
  const application = decodeURIComponent(new URL(requireEnvironment("DATABASE_URL")).username);
  const key = parseBackupKey(process.env.BACKUP_KEY, process.env.ENCRYPTION_KEYS);
  // Confere o arquivo inteiro antes de tocar no banco.
  const dump = openBackup(key, readFileSync(path));
  await asOwner(async (db) => {
    const [found] = await db.execute<{ tables: number }>(
      sql`select count(*)::int as tables from information_schema.tables where table_schema = 'public'`,
    );
    if (found!.tables > 0) throw new BackupError("Este banco não está vazio. Crie um novo e aponte para ele.");
  });
  const options = ["--single-transaction", "--exit-on-error", "--no-owner", "--no-privileges", "--no-comments"];
  await runPostgresTool("pg_restore", owner, [...options, `--dbname=${new URL(owner).pathname.slice(1)}`], dump);
  await migrateDatabase(owner, application);
  console.log("Banco restaurado. Se alguém foi apagado depois do dia desta cópia, apague de novo.");
}

const [path] = process.argv.slice(2);
if (!path) {
  refuse("Use: npm run db:restore -- <arquivo>");
} else {
  try {
    await restore(path);
  } catch (error) {
    if (!(error instanceof BackupError)) throw error;
    refuse(error.message);
  }
}
