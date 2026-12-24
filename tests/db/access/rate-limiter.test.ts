import { randomBytes } from "node:crypto";
import { expect, test } from "vitest";
import { createPostgresRateLimiter } from "@/infrastructure/security/postgres-rate-limiter";
import { describeRateLimiter } from "../../unit/security/rate-limiter-cases";
import { prepareTestDatabase } from "../repositories/database";

const database = prepareTestDatabase();
const limit = { max: 5, windowSeconds: 900 };
const clock = { now: () => "2027-03-15T10:00:00.000Z" };

// Com o papel da aplicação, como em produção. Chave nova a cada caso separa as contas na mesma tabela.
describeRateLimiter("Postgres", async (now) =>
  createPostgresRateLimiter(database.application, { clock: now, lookupKey: randomBytes(32) }),
);

test("dois servidores somam na mesma conta", async () => {
  const lookupKey = randomBytes(32);
  const servers = [database.application, database.open({ max: 5 })].map((db) =>
    createPostgresRateLimiter(db, { clock, lookupKey }),
  );
  const decisions = await Promise.all(Array.from({ length: 40 }, (_, turn) => servers[turn % 2]!.hit("x", limit)));
  expect(decisions.filter(({ allowed }) => allowed)).toHaveLength(5);
});

test("o endereço de quem errou não fica no banco, nem como hash que se adivinhe", async () => {
  const limiter = createPostgresRateLimiter(database.application, { clock, lookupKey: randomBytes(32) });
  await limiter.hit("signIn:203.0.113.77", limit);
  const rows = await database.owner`
    select 1 from rate_limits
     where key = sha256(convert_to('signIn:203.0.113.77', 'UTF8')) or position(convert_to('203.0.113', 'UTF8') in key) > 0`;
  expect(rows).toHaveLength(0);
});
