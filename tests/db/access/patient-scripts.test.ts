import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prepareTestDatabase } from "../repositories/database";
import { runScript } from "./scripts";

const database = prepareTestDatabase();
const env = () => ({ DATABASE_OWNER_URL: database.ownerUrl, ENCRYPTION_KEYS: `teste-1:${"1a".repeat(32)}` });

let folder = "";
beforeAll(async () => {
  folder = await mkdtemp(join(tmpdir(), "ap-exportacao-"));
});
afterAll(() => rm(folder, { recursive: true, force: true }));

describe.each(["export-patient", "erase-patient"])("%s", { timeout: 60_000 }, (name) => {
  it("id torto é um id que não existe, sem a pilha do banco", async () => {
    const { code, output } = await runScript(name, { env: env(), options: ["nada"] });
    expect({ code, output: output.trim() }).toEqual({ code: 1, output: "Esse id não existe." });
  });

  it("sem id, diz como usar", async () => {
    const { code, output } = await runScript(name, { env: env() });
    expect(code).toBe(1);
    expect(output).toContain("<id>");
  });
});

describe("export-patient com anamnese enviada", { timeout: 60_000 }, () => {
  it("entrega os dados e um PDF por anamnese, numa pasta fechada", async () => {
    const seed = await runScript("seed", { env: env(), options: ["--demo"] });
    expect(seed).toMatchObject({ code: 0 });
    const [answered] = await database.owner<{ id: string }[]>`
      select patient_id as id from appointments
      where id in (select appointment_id from intake_versions) limit 1`;

    const target = join(folder, "respondeu");
    const { code, output } = await runScript("export-patient", { env: env(), options: [answered!.id, target] });
    expect({ code, output }).toMatchObject({ code: 0, output: expect.stringContaining(target) });
    const files = await readdir(target);
    const pdfs = files.filter((file) => file.endsWith(".pdf"));
    expect(files).toContain("dados.json");
    expect(pdfs.length).toBeGreaterThan(0);
    for (const file of pdfs) {
      expect(file).toMatch(/^anamnese-\d{4}-\d{2}-\d{2}-\d{4}\.pdf$/);
      expect((await readFile(join(target, file))).subarray(0, 5).toString()).toBe("%PDF-");
      expect((await stat(join(target, file))).mode & 0o777).toBe(0o600);
    }
  });

  it("um arquivo só se diz no singular", async () => {
    const id = randomUUID();
    await database.owner`
      insert into patients (id, professional_id, name, phone, key, created_at)
      select ${id}, id, 'Rui Sales', '11900000099', '11900000099 rui sales', now() from professionals limit 1`;
    const { output } = await runScript("export-patient", { env: env(), options: [id, join(folder, "rui")] });
    expect(output).toMatch(/^1 arquivo em /m);
  });
});
