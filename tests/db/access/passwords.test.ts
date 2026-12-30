import { describe, expect, it } from "vitest";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { REFUSED_PASSWORDS } from "../../unit/security/refused-passwords";
import { prepareTestDatabase } from "../repositories/database";
import { runScript } from "./scripts";

const PASSWORD = "cinco jacas na varanda";
const KEYS = `teste-1:${"1a".repeat(32)}`;
const database = prepareTestDatabase();
const NOW = new Date().toISOString();
const later = (hours: number) => new Date(Date.parse(NOW) + hours * 3_600_000).toISOString();

describe("hash-password", { timeout: 60_000 }, () => {
  it("lê a senha da entrada e só mostra o hash", async () => {
    const { code, output } = await runScript("hash-password", { input: `${PASSWORD}\n` });
    expect(code).toBe(0);
    expect(output.trim()).toMatch(/^scrypt\$131072\$8\$1\$[\w-]{22}\$[\w-]{43}$/);
    expect(await createPasswordHasher().verify(PASSWORD, output.trim())).toBe(true);
  });

  it.each(REFUSED_PASSWORDS)("recusa a senha %s, sem repetir o que foi digitado", async (_why, input) => {
    const { code, output } = await runScript("hash-password", { input });
    expect(code).toBe(1);
    expect(output).toContain("15");
    expect(output).not.toContain(input);
  });
});

describe("reset-password", { timeout: 60_000 }, () => {
  const env = () => ({ DATABASE_URL: database.applicationUrl, ENCRYPTION_KEYS: KEYS });

  it("sem conta no banco, diz o que rodar antes", async () => {
    const { code, output } = await runScript("reset-password", { env: env(), input: PASSWORD });
    expect(code).toBe(1);
    expect(output).toContain("db:seed");
  });

  it("troca a senha, derruba todas as sessões e mantém o segundo fator, a não ser que peçam", async () => {
    const { unitOfWork } = await database.createPractice();
    const read = () =>
      unitOfWork.run(async ({ account, sessions, audit }) => ({
        account: await account.read(),
        sessions: await sessions.active(NOW),
        trail: await audit.recent(10),
      }));
    await unitOfWork.run(async ({ account, sessions }) => {
      await account.update({ passwordHash: "antigo", totpSecret: "JBSWY3DPEHPK3PXP" });
      await account.replaceRecoveryCodes(["ab".repeat(32)]);
      for (const digit of ["1", "2"]) {
        await sessions.add({
          id: `0a1b2c3d-0000-4000-8000-00000000000${digit}`,
          hash: digit.repeat(64),
          use: "panel",
          device: "Safari no iPhone",
          startedAt: NOW,
          expiresAt: later(12),
          idleUntil: null,
        });
      }
    });

    for (const [, input] of REFUSED_PASSWORDS) {
      expect(await runScript("reset-password", { env: env(), input })).toMatchObject({ code: 1 });
    }
    expect((await read()).account.passwordHash).toBe("antigo");

    const reset = await runScript("reset-password", { env: env(), input: `${PASSWORD}\n` });
    expect(reset).toMatchObject({ code: 0 });
    expect(reset.output).not.toMatch(/jacas|scrypt|1a1a/);
    const after = await read();
    expect(await createPasswordHasher().verify(PASSWORD, after.account.passwordHash)).toBe(true);
    expect(after.account.totpSecret).toBe("JBSWY3DPEHPK3PXP");
    expect(after.account.devicesValidFrom > NOW).toBe(true);
    expect(after.sessions).toEqual([]);
    expect(after.trail).toMatchObject([{ action: "password_changed", actor: "system", outcome: "ok" }]);

    const lostPhone = await runScript("reset-password", {
      env: env(),
      input: `${PASSWORD} e mais`,
      options: ["--remove-second-factor"],
    });
    expect(lostPhone.code).toBe(0);
    expect((await read()).account.totpSecret).toBeNull();
    expect(await unitOfWork.run(({ account }) => account.useRecoveryCode("ab".repeat(32), NOW))).toBe(false);
  });

  it("opção desconhecida não é ignorada", async () => {
    const { code, output } = await runScript("reset-password", { env: env(), input: PASSWORD, options: ["--tirar"] });
    expect(code).toBe(1);
    expect(output).toContain("--remove-second-factor");
  });
});
