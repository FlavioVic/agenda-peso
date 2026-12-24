/**
 * Tudo o que o sistema guarda de uma pessoa, para entregar a ela:
 *
 *   npx tsx --env-file-if-exists=.env scripts/export-patient.ts <id> [pasta]
 *
 * O id está no endereço da ficha, no painel. A pasta nasce fechada para os outros usuários da máquina. Apague-a
 * depois de entregar: ali os dados não estão mais cifrados.
 */
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { count } from "@/content/format";
import { intakeDocument } from "@/infrastructure/pdf";
import { exportPatient } from "@/infrastructure/postgres";
import { asOwner, isId, openPractice, refuse } from "./practice";

const { positionals } = parseArgs({ allowPositionals: true });
const [patientId, target = `exportacao-${new Date().toISOString().slice(0, 10)}-${patientId?.slice(0, 8)}`] =
  positionals;

if (!patientId) refuse("Diga o id do paciente: scripts/export-patient.ts <id> [pasta]");
else if (!isId(patientId)) refuse("Esse id não existe.");
else {
  await asOwner(async (db) => {
    const files = await exportPatient(
      db,
      {
        unitOfWork: await openPractice(db),
        clock: { now: () => new Date().toISOString() },
        ids: { next: randomUUID },
        document: intakeDocument,
      },
      patientId,
    );
    if (!files) return refuse("Não há cadastro com esse id, ou ele já foi apagado.");
    const folder = resolve(target);
    // Sem `recursive`, pasta que já existe é erro: ela poderia estar aberta para os outros.
    await mkdir(folder, { mode: 0o700 });
    for (const { name, content } of files) await writeFile(join(folder, name), content, { mode: 0o600 });
    console.log(`${count(files.length, "arquivo", "arquivos")} em ${folder}`);
  });
}
