import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { sql } from "drizzle-orm";
import { BackupError } from "./backup-file";
import { asOwner } from "./practice";

/**
 * Roda uma ferramenta do Postgres. O endereço vai pelo ambiente: na linha de comando, a senha apareceria para qualquer
 * um que listasse os processos da máquina. O que ela reclama também não sai inteiro, porque pode trazer dado de gente.
 */
export async function runPostgresTool(
  tool: "pg_dump" | "pg_restore" | "psql",
  url: string,
  options: string[],
  input?: Buffer,
): Promise<Buffer> {
  const folder = process.env.PG_BIN ?? (await findFolder(tool));
  const run = spawnSync(folder ? `${folder}/${tool}` : tool, options, {
    env: { NODE_ENV: "production", PATH: process.env.PATH, ...connectionOf(url) },
    maxBuffer: 2 ** 31 - 1,
    ...(input && { input }),
  });
  if (run.error) throw new BackupError(`Não consegui rodar o ${tool}. Instale as ferramentas do Postgres.`);
  if (run.status !== 0) {
    const [reason = ""] = run.stderr.toString().split("\n");
    throw new BackupError(`O ${tool} parou: ${reason.replace(/^p\w+:( error:|<stdin>:\d+:)? /, "")}`);
  }
  return run.stdout;
}

/** A da mesma versão do banco, quando está instalada: uma mais velha que ele se recusa a copiar. */
async function findFolder(tool: string) {
  let version = "";
  await asOwner(async (db) => {
    const [found] = await db.execute<{ version: string }>(sql`select current_setting('server_version') as version`);
    version = String(Number.parseInt(found!.version, 10));
  });
  const folders = [`/usr/lib/postgresql/${version}/bin`, `/opt/homebrew/opt/postgresql@${version}/bin`];
  return folders.find((folder) => existsSync(`${folder}/${tool}`));
}

function connectionOf(url: string): Record<string, string> {
  const { hostname, port, username, password, pathname, searchParams } = new URL(url);
  const sslMode = searchParams.get("sslmode");
  return {
    PGHOST: hostname,
    PGPORT: port || "5432",
    PGUSER: decodeURIComponent(username),
    PGPASSWORD: decodeURIComponent(password),
    PGDATABASE: decodeURIComponent(pathname.slice(1)),
    ...(sslMode && { PGSSLMODE: sslMode }),
    // Sem isto ele procura o certificado num arquivo que quase ninguém tem.
    ...(sslMode === "verify-full" && { PGSSLROOTCERT: "system" }),
  };
}
