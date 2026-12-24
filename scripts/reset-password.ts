/**
 * Define a senha da conta quando ela foi esquecida, ou pela primeira vez:
 *   npx tsx --env-file-if-exists=.env scripts/reset-password.ts
 * Encerra todas as sessões. Com --remove-second-factor, desliga também o segundo fator, para quem perdeu o celular
 * e os códigos de recuperação.
 */
import { randomUUID } from "node:crypto";
import { parseArgs } from "node:util";
import { resetPassword } from "@/application/access/reset-password";
import { createUnitOfWork, findProfessionalId, openDatabase } from "@/infrastructure/postgres";
import { createCipher } from "@/infrastructure/security/cipher";
import { parseKeyring } from "@/infrastructure/security/keyring";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { requireEnvironment } from "./environment";
import { PASSWORD_RULE, readPassword } from "./read-password";

const removeSecondFactor = readOptions();
const cipher = createCipher(parseKeyring(requireEnvironment("ENCRYPTION_KEYS")));
const db = openDatabase(requireEnvironment("DATABASE_URL"), { max: 1 });

try {
  const professionalId = await findProfessionalId(db);
  if (!professionalId) throw new Error("O banco ainda não tem conta. Rode npm run db:seed.");
  const reset = await resetPassword(
    {
      unitOfWork: createUnitOfWork(db, { professionalId, cipher }),
      clock: { now: () => new Date().toISOString() },
      ids: { next: randomUUID },
      passwords: createPasswordHasher(),
    },
    { password: await readPassword(), removeSecondFactor },
  );
  if (!reset.ok) throw new Error(PASSWORD_RULE);
  console.log("Senha trocada. Todas as sessões foram encerradas.");
  if (removeSecondFactor) console.log("O segundo fator está desligado. Ligue de novo em Ajustes.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Não deu para trocar a senha.");
  process.exitCode = 1;
} finally {
  await db.$client.end();
}

function readOptions(): boolean {
  try {
    const { values } = parseArgs({ options: { "remove-second-factor": { type: "boolean", default: false } } });
    return values["remove-second-factor"];
  } catch {
    console.error("A única opção é --remove-second-factor.");
    process.exit(1);
  }
}
