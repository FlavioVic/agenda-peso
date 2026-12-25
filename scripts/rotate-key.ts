/**
 * Passa tudo o que é cifrado para a chave nova, com o produto no ar. Uma vez por ano, ou em até 24 h depois de
 * uma suspeita:
 *   1. Ponha a chave nova na frente em ENCRYPTION_KEYS ("2027:...,2026:...") e reinicie o produto.
 *   2. npx tsx --env-file-if-exists=.env scripts/rotate-key.ts
 *   3. Tire a antiga de ENCRYPTION_KEYS e reinicie de novo. Guarde-a enquanto existir cópia de segurança feita com ela.
 */
import { openDatabase, resealBatch } from "@/infrastructure/postgres";
import { createCipher } from "@/infrastructure/security/cipher";
import { parseKeyring } from "@/infrastructure/security/keyring";
import { requireEnvironment } from "./environment";

const BATCH = 200;

try {
  const keyring = parseKeyring(process.env.ENCRYPTION_KEYS);
  const cipher = createCipher(keyring);
  // Só o dono do banco pode mexer numa anamnese enviada, e só para isto.
  const db = openDatabase(requireEnvironment("DATABASE_OWNER_URL"), { max: 1, hasTimeLimit: false });
  try {
    let renewed = 0;
    for (let found = -1; found !== 0; renewed += found) {
      found = await resealBatch(db, cipher, keyring.current.id, BATCH);
    }
    const { id } = keyring.current;
    console.log(renewed === 0 ? `Nada fora da chave "${id}".` : `${renewed} registros passaram para a chave "${id}".`);
    console.log("As outras chaves já podem sair de ENCRYPTION_KEYS.");
  } finally {
    await db.$client.end();
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "A troca de chave parou.");
  process.exitCode = 1;
}
