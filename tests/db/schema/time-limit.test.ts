import { sql } from "drizzle-orm";
import { expect, test } from "vitest";
import { openDatabase } from "@/infrastructure/postgres";
import { prepareTestDatabase } from "../repositories/database";

const database = prepareTestDatabase();

const limitOf = async (options: { hasTimeLimit?: boolean }) => {
  const db = openDatabase(database.ownerUrl, { max: 1, ...options });
  try {
    return [...(await db.execute(sql`show statement_timeout`))];
  } finally {
    await db.$client.end();
  }
};

test("quem atende visita desiste em 15 segundos; migração e troca de chave não têm prazo", async () => {
  expect(await limitOf({})).toEqual([{ statement_timeout: "15s" }]);
  expect(await limitOf({ hasTimeLimit: false })).toEqual([{ statement_timeout: "0" }]);
});
