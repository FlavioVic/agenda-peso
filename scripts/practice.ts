import { id } from "@/application/shared/schemas";
import { createUnitOfWork, type Database, findProfessionalId, openDatabase } from "@/infrastructure/postgres";
import { createCipher } from "@/infrastructure/security/cipher";
import { parseKeyring } from "@/infrastructure/security/keyring";
import { requireEnvironment } from "./environment";

/** Só os scripts de manutenção entram como dono do banco. O produto nunca. */
export async function asOwner(work: (db: Database) => Promise<void>): Promise<void> {
  const db = openDatabase(requireEnvironment("DATABASE_OWNER_URL"), { max: 1, hasTimeLimit: false });
  try {
    await work(db);
  } finally {
    await db.$client.end();
  }
}

export const readCipher = () => createCipher(parseKeyring(requireEnvironment("ENCRYPTION_KEYS")));

export async function openPractice(db: Database) {
  const professionalId = await findProfessionalId(db);
  if (!professionalId) throw new Error("O banco ainda não tem conta. Rode npm run db:seed.");
  return createUnitOfWork(db, { professionalId, cipher: readCipher() });
}

/** Id torto o banco recusa com a pilha inteira na tela. */
export const isId = (text: string) => id.safeParse(text).success;

/** Fim de script que não fez o que foi pedido. */
export function refuse(message: string): void {
  console.error(message);
  process.exitCode = 1;
}
