/**
 * Tira uma cópia inteira do banco, cifrada, e confere que ela abre:
 *
 *   npm run db:backup -- <pasta> [--guardar 30]
 *
 * Para rodar todo dia, no agendador do servidor, com a pasta indo para fora dele. `--guardar 30` apaga da pasta as
 * cópias daqui com mais de 30 dias: é nelas que o dado de quem pediu para ser apagado ainda vive.
 *
 * Sem `BACKUP_KEY` a cópia não abre, e sem `ENCRYPTION_KEYS` as respostas dentro dela também não. Guarde as duas longe
 * da pasta das cópias.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { BackupError, openBackup, parseBackupKey, sealBackup } from "./backup-file";
import { requireEnvironment } from "./environment";
import { refuse } from "./practice";
import { runPostgresTool } from "./postgres-tool";

const DAY = 24 * 60 * 60 * 1000;
const NAME = /^agenda-peso-(\d{4}-\d\d-\d\d)T(\d\d)(\d\d)(\d\d)Z\.copia$/;

const { positionals, values } = parseArgs({ allowPositionals: true, options: { guardar: { type: "string" } } });
const [folder] = positionals;
const days = values.guardar === undefined ? null : Number(values.guardar);

async function backUp(folder: string) {
  const url = requireEnvironment("DATABASE_OWNER_URL");
  const key = parseBackupKey(process.env.BACKUP_KEY, process.env.ENCRYPTION_KEYS);
  // Dono e permissões não vão: quem restaura pode ter outros nomes, e a migração acerta os dois.
  const dump = await runPostgresTool("pg_dump", url, ["--format=custom", "--no-owner", "--no-privileges"]);

  const now = new Date();
  const name = `agenda-peso-${now.toISOString().slice(0, 19).replaceAll(":", "")}Z.copia`;
  const path = join(folder, name);
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  writeFileSync(path, sealBackup(key, dump), { mode: 0o600, flag: "wx" });
  // Relê do disco: cópia que não abre só seria descoberta no pior dia.
  if (!openBackup(key, readFileSync(path)).equals(dump)) throw new BackupError("A cópia não ficou igual ao banco.");
  const removed = days === null ? 0 : removeOld(folder, now.getTime() - days * DAY);
  console.log(`Cópia pronta: ${path}${removed > 0 ? `. Cópias vencidas apagadas: ${removed}` : ""}`);
}

/** Só depois de a nova estar pronta, e só o que tem o nome que este script dá. */
function removeOld(folder: string, before: number): number {
  const old = readdirSync(folder).filter((name) => {
    const [, day, hours, minutes, seconds] = NAME.exec(name) ?? [];
    return day !== undefined && Date.parse(`${day}T${hours}:${minutes}:${seconds}Z`) < before;
  });
  for (const name of old) rmSync(join(folder, name));
  return old.length;
}

if (!folder || (days !== null && !(Number.isInteger(days) && days > 0))) {
  refuse("Use: npm run db:backup -- <pasta> [--guardar 30]");
} else {
  try {
    await backUp(folder);
  } catch (error) {
    if (!(error instanceof BackupError)) throw error;
    refuse(error.message);
  }
}
