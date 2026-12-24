import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { issueLink } from "@/application/access";
import type { Database } from "@/infrastructure/postgres";
import { createPostgresRateLimiter } from "@/infrastructure/security/postgres-rate-limiter";
import { prepareTestDatabase } from "../repositories/database";
import { openStaff, turnTotpOn } from "../../unit/security/staff";
import { bookVisit, createWorld, PASSWORD, type World } from "../../unit/security/world";

const database = prepareTestDatabase();
let world: World;
const open = (name: string, address?: string) => openStaff(world, name, address ? { address } : {});

async function openPractice(db: Database = database.application) {
  const { unitOfWork } = await database.createPractice(db);
  const memory = await createWorld();
  const { clock, passwords } = memory.deps;
  const limiter = createPostgresRateLimiter(db, { clock, lookupKey: randomBytes(32) });
  const passwordHash = await passwords.hash(PASSWORD);
  await unitOfWork.run(({ account }) => account.update({ passwordHash, devicesValidFrom: "2026-01-01T00:00:00.000Z" }));
  return { ...memory, deps: { ...memory.deps, unitOfWork, limiter } };
}

describe("entrada sobre o Postgres", () => {
  beforeAll(async () => {
    world = await openPractice();
  });

  it("o mesmo código em dez pedidos simultâneos abre uma sessão; o de recuperação também", async () => {
    const phone = open("celular");
    await phone.enter({ own: true });
    const { code, recoveryCodes } = await turnTotpOn(world, phone);
    for (const typed of [code(), recoveryCodes[0]!]) {
      const results = await Promise.all(
        Array.from({ length: 10 }, (_, turn) => open(`a${turn}`, `192.0.2.${turn}`).enter({ code: typed })),
      );
      expect(results.filter(({ ok }) => ok)).toHaveLength(1);
    }
  });

  it("trinta senhas erradas simultâneas da mesma origem: cinco são conferidas, e o aparelho conhecido entra", async () => {
    world = await openPractice();
    await open("dele", "203.0.113.5").enter();
    const results = await Promise.all(
      Array.from({ length: 30 }, () => open("robô", "203.0.113.5").enter({ password: "errada de propósito" })),
    );
    const errors = results.map((result) => (result.ok ? "entrou" : result.error));
    expect(errors.filter((error) => error === "wrong")).toHaveLength(5);
    expect(errors.filter((error) => error === "locked")).toHaveLength(25);
    expect(await open("robô", "203.0.113.5").enter()).toMatchObject({ error: "locked" });
    expect(await open("dele", "203.0.113.5").enter()).toMatchObject({ ok: true });
  });

  it("com uma conexão só, nada espera por outra", { timeout: 20_000 }, async () => {
    world = await openPractice(database.open({ max: 1 }));
    const phone = open("celular");
    await phone.enter({ own: true });
    const { code } = await turnTotpOn(world, phone);
    expect(await phone.disableTotp(code())).toMatchObject({ ok: true });
    const next = "cinco jacas na varanda";
    expect(await phone.changePassword({ current: PASSWORD, next })).toMatchObject({ ok: true });
    const visitors = Array.from({ length: 5 }, (_, turn) => open(`novo ${turn}`));
    const entered = await Promise.all(visitors.map((visitor) => visitor.enter({ password: next })));
    expect(entered.every(({ ok }) => ok)).toBe(true);
    expect(await Promise.all([phone, ...visitors].map(({ isIn }) => isIn()))).toEqual(Array(6).fill(true));
  });

  it("encerrar uma sessão que não existe não encerra nada nem quebra", async () => {
    world = await openPractice();
    const phone = open("celular");
    await phone.enter({ own: true });
    for (const id of ["", "x", "0a1b2c3d-0000-4000-8000-000000000001"]) await phone.endSession(id);
    expect((await phone.security()).sessions).toHaveLength(1);
  });

  it("trocar a senha com três sessões deixa uma", async () => {
    world = await openPractice();
    const staff = [open("a"), open("b"), open("c")];
    for (const each of staff) await each.enter({ own: true });
    expect((await staff[2]!.security()).sessions).toHaveLength(3);
    expect(await staff[2]!.changePassword({ current: PASSWORD, next: "cinco jacas na varanda" })).toMatchObject({
      ok: true,
    });
    expect(await Promise.all(staff.map(({ isIn }) => isIn()))).toEqual([false, false, true]);
    expect((await staff[2]!.security()).sessions).toHaveLength(1);
  });
});

it("a cópia do banco não traz token, senha, segredo, código nem endereço (S06, S24, S25, S32)", async () => {
  world = await openPractice();
  const phone = open("celular", "203.0.113.200");
  await phone.enter({ own: true });
  const { secret, recoveryCodes, code } = await turnTotpOn(world, phone);
  await open("notebook", "203.0.113.201").enter({ code: code() });
  await open("robô", "203.0.113.202").enter({ password: "errada de propósito" });
  const link = await world.deps.unitOfWork.run(async (repositories) =>
    issueLink(repositories, world.deps, await bookVisit(repositories), "booking"),
  );
  const cookies = [await phone.session.read(), await open("notebook").session.read()].flatMap(Object.values);

  const installed = "/usr/lib/postgresql/16/bin/pg_dump";
  const dump = execFileSync(existsSync(installed) ? installed : "pg_dump", ["--inserts", database.ownerUrl], {
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  // O que devia estar lá está: senão, procurar segredo numa cópia vazia passaria sempre.
  expect(dump).toContain("Ana Prado");
  expect(dump).toContain(link.hash);
  const secrets = [link.token, secret, PASSWORD, "203.0.113", ...recoveryCodes, ...cookies];
  expect(secrets.every((value) => value.length >= 9)).toBe(true);
  for (const value of secrets) {
    const text = Buffer.from(value);
    const bytes = Buffer.from(value, "base64url");
    for (const form of [value, text.toString("base64"), text.toString("hex"), bytes.toString("hex")]) {
      // `includes` e não `toContain`: se falhar, o teste não imprime o segredo.
      expect(dump.includes(form)).toBe(false);
    }
  }
});
