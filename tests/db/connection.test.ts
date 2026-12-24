import postgres from "postgres";
import { afterAll, expect, test } from "vitest";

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
