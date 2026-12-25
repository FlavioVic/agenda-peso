import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { openDatabase } from "./client";
import { grantApplication } from "./grants";

const migrationsFolder = fileURLToPath(new URL("../../../drizzle", import.meta.url));

/** Leva o banco até a última versão e acerta as permissões da aplicação. Banco em dia não muda. */
export async function migrateDatabase(ownerUrl: string, applicationRole: string): Promise<void> {
  const db = openDatabase(ownerUrl, { max: 1, hasTimeLimit: false });
  try {
    await migrate(db, { migrationsFolder });
    await grantApplication(db, applicationRole);
  } finally {
    await db.$client.end();
  }
}
