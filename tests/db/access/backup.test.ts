import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { createClinic, plantClinic } from "@/fixtures";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { tokenService } from "@/infrastructure/security/token-service";
import { prepareTestDatabase } from "../repositories/database";
import { dumpDatabase } from "../repositories/dump";
import { runScript } from "./scripts";

const BACKUP_KEY = "3c".repeat(32);
const ENCRYPTION_KEYS = `teste-1:${"1a".repeat(32)}`;
const database = prepareTestDatabase();
const target = `${new URL(database.ownerUrl).pathname.slice(1)}_volta`;
const admin = postgres(process.env.TEST_DATABASE_URL!, { max: 1, onnotice: () => {} });
const folder = mkdtempSync(join(tmpdir(), "copia-"));

const pointTo = (url: string) => Object.assign(new URL(url), { pathname: target }).href;
const fresh = { DATABASE_OWNER_URL: pointTo(database.ownerUrl), DATABASE_URL: pointTo(database.applicationUrl) };
const keys = { BACKUP_KEY, ENCRYPTION_KEYS };
const backUp = (env: Record<string, string> = {}, ...options: string[]) =>
  runScript("backup", {
    env: { DATABASE_OWNER_URL: database.ownerUrl, ...keys, ...env },
    options: [folder, ...options],
  });
const restore = (file: string, env: Record<string, string> = {}) =>
  runScript("restore", { env: { ...fresh, ...keys, ...env }, options: [file] });
/** O banco inteiro como texto: tabelas, regras, permissões e cada linha. Algumas versões põem uma senha sorteada no texto. */
const linesOf = (url: string) =>
  dumpDatabase(url)
    .split("\n")
    .filter((line) => !/^\\(un)?restrict /.test(line))
    .toSorted();

afterAll(async () => {
  await admin`drop database if exists ${admin(target)}`;
  await admin.end();
});

describe("cópia de segurança", { timeout: 120_000 }, () => {
  it("vai e volta igual, cifrada, e só entra em banco vazio", async () => {
    const { unitOfWork } = await database.createPractice();
    const clinic = createClinic("2027-03-10T12:00:00.000Z");
    await plantClinic({ unitOfWork, tokens: tokenService, passwords: createPasswordHasher() }, clinic);

    writeFileSync(join(folder, "agenda-peso-2020-01-01T000000Z.copia"), "velha");
    writeFileSync(join(folder, "outra-coisa.txt"), "fica");
    const made = await backUp({}, "--guardar", "30");
    expect(made).toEqual({ code: 0, output: expect.stringContaining("Cópias vencidas apagadas: 1") });
    const names = readdirSync(folder).toSorted();
    expect(names).toEqual([expect.stringMatching(/^agenda-peso-.*Z\.copia$/), "outra-coisa.txt"]);
    const file = join(folder, names[0]!);
    expect(readFileSync(file).includes(clinic.patients[0]!.name)).toBe(false);

    expect(await restore(file, { BACKUP_KEY: "4d".repeat(32) })).toMatchObject({ code: 1 });
    const broken = readFileSync(file);
    broken[broken.length - 1]! ^= 1;
    writeFileSync(join(folder, "estragada"), broken);
    expect((await restore(join(folder, "estragada"))).output).toContain("não abriu");

    await admin`create database ${admin(target)}`;
    const back = await restore(file);
    expect(back).toEqual({ code: 0, output: expect.stringContaining("Banco restaurado") });
    expect(linesOf(fresh.DATABASE_OWNER_URL)).toEqual(linesOf(database.ownerUrl));
    expect((await restore(file)).output).toContain("não está vazio");
  });

  it("sem chave, ou com a mesma chave das respostas, não faz cópia", async () => {
    for (const key of ["", "curta", "1a".repeat(32)]) {
      const { code, output } = await backUp({ BACKUP_KEY: key });
      expect(code).toBe(1);
      expect(output).toContain("BACKUP_KEY");
    }
  });
});
