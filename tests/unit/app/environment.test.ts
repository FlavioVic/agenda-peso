import { describe, expect, it } from "vitest";
import { EnvironmentError, readEnvironment } from "@/infrastructure/env";

const complete = {
  NODE_ENV: "production",
  APP_URL: "https://agenda.example.com",
  DATABASE_URL: "postgres://app:segredo-do-banco@db/agenda",
  ENCRYPTION_KEYS: `principal:${"a1".repeat(32)}`,
  LOOKUP_KEY: "b2".repeat(32),
  SCHEDULER_SECRET: "c3".repeat(32),
  TRUSTED_PROXY: "0",
};
const problemsOf = (change: Record<string, string | undefined>): readonly string[] => {
  try {
    readEnvironment({ ...complete, ...change });
    return [];
  } catch (error) {
    return error instanceof EnvironmentError ? error.problems : [String(error)];
  }
};

describe("ambiente", () => {
  it("lê o que está completo", () => {
    expect(readEnvironment({ ...complete, REQUIRE_TOTP: "1" })).toMatchObject({
      site: "https://agenda.example.com",
      isProduction: true,
      isSecure: true,
      requireTotp: true,
      trustsProxy: false,
    });
  });

  it.each(["APP_URL", "DATABASE_URL", "ENCRYPTION_KEYS", "LOOKUP_KEY", "SCHEDULER_SECRET"])(
    "sem %s, diz só o que falta",
    (name) => expect(problemsOf({ [name]: undefined })).toEqual([`Falta ${name}.`]),
  );

  it.each([
    ["APP_URL", "http://agenda.example.com"],
    ["APP_URL", "https://agenda.example.com/consultorio"],
    ["APP_URL", "agenda"],
    ["DATABASE_URL", "mysql://segredo@db/agenda"],
    ["LOOKUP_KEY", "curta-demais"],
    ["REQUIRE_TOTP", "sim"],
    ["SETUP_CODE", "facil"],
    ["TRUSTED_PROXY", "true"],
    ["SMTP_URL", "servidor-de-email"],
  ])("%s com %s não sobe, e o valor não aparece", (name, value) => {
    const problems = problemsOf({ [name]: value });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.join()).not.toContain(value);
  });

  it("em produção com https, não sobe sem dizer se há proxy na frente", () => {
    for (const TRUSTED_PROXY of [undefined, ""]) expect(problemsOf({ TRUSTED_PROXY })).toHaveLength(1);
    expect(problemsOf({ TRUSTED_PROXY: "1" })).toEqual([]);
    expect(problemsOf({ TRUSTED_PROXY: undefined, APP_URL: "http://localhost:3000" })).toEqual([]);
    expect(problemsOf({ TRUSTED_PROXY: undefined, NODE_ENV: "development" })).toEqual([]);
  });

  it("conta tudo de uma vez, em vez de um problema por partida", () => {
    expect(problemsOf({ APP_URL: "", DATABASE_URL: "", LOOKUP_KEY: "" })).toHaveLength(3);
  });

  it("localhost pode ficar sem HTTPS, inclusive depois do build", () => {
    expect(readEnvironment({ ...complete, APP_URL: "http://localhost:3000" })).toMatchObject({ isSecure: false });
  });
});
