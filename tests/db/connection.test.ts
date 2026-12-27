import postgres from "postgres";
import { sql as query } from "drizzle-orm";
import { afterAll, expect, test } from "vitest";
import { createWaker, openDatabase } from "@/infrastructure/postgres";

const sql = postgres(process.env.TEST_DATABASE_URL!, { max: 1 });

afterAll(() => sql.end());

test("o Postgres dos testes tem o que o produto exige: versão 16 e btree_gist", async () => {
  const [server] = await sql`
    select current_setting('server_version_num')::int as version,
           exists (select from pg_available_extensions where name = 'btree_gist') as gist
  `;
  expect(server!.version).toBeGreaterThanOrEqual(160_000);
  expect(server!.gist).toBe(true);
});

test("depois de um sono em que o banco soltou as conexões, a primeira visita não vê erro", async () => {
  // Tantas conexões quanto o site abre: descobrir uma morta não basta, tem de trocar todas.
  const db = openDatabase(process.env.TEST_DATABASE_URL!);
  let now = 0;
  const wake = createWaker(db, () => now);
  try {
    const pids = await Promise.all(
      Array.from({ length: 10 }, () =>
        db.execute<{ pid: number }>(query`select pg_backend_pid() as pid, pg_sleep(0.05)`),
      ),
    );
    for (const [row] of pids) await sql`select pg_terminate_backend(${row!.pid})`;
    now = 60_000;
    // Duas pessoas ao mesmo tempo, como na abertura da página.
    const visits = [1, 2].map(async () => {
      await wake();
      return db.execute(query`select 1`);
    });
    await expect(Promise.all(visits)).resolves.toHaveLength(2);
  } finally {
    await db.$client.end();
  }
});
