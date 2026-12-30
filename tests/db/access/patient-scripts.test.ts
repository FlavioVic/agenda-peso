import { describe, expect, it } from "vitest";
import { prepareTestDatabase } from "../repositories/database";
import { runScript } from "./scripts";

const database = prepareTestDatabase();
const env = () => ({ DATABASE_OWNER_URL: database.ownerUrl, ENCRYPTION_KEYS: `teste-1:${"1a".repeat(32)}` });

describe("erase-patient", { timeout: 60_000 }, () => {
  it("id torto é um id que não existe, sem a pilha do banco", async () => {
    const { code, output } = await runScript("erase-patient", { env: env(), options: ["nada"] });
    expect({ code, output: output.trim() }).toEqual({ code: 1, output: "Esse id não existe." });
  });

  it("sem id, diz como usar", async () => {
    const { code, output } = await runScript("erase-patient", { env: env() });
    expect(code).toBe(1);
    expect(output).toContain("<id>");
  });
});
