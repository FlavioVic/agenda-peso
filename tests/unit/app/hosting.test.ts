import { describe, expect, it } from "vitest";
import { type EnvironmentError, readEnvironment } from "@/infrastructure/env";
import { fromHosting } from "@/infrastructure/hosting";

const OWNER =
  "postgres://dono:senha-do-dono@ep-mesa.sa-east-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require";
const APPLICATION =
  "postgres://agenda_peso_app:papel-que-so-le-e-escreve@ep-mesa.sa-east-1.aws.neon.tech/neondb?sslmode=verify-full";
const vercel = {
  NODE_ENV: "production",
  VERCEL: "1",
  VERCEL_PROJECT_PRODUCTION_URL: "agenda-peso.vercel.app",
  DATABASE_URL: OWNER,
  DATABASE_URL_UNPOOLED: OWNER,
  APP_DATABASE_PASSWORD: "papel-que-so-le-e-escreve",
  ENCRYPTION_KEYS: `principal:${"1a".repeat(32)}`,
  LOOKUP_KEY: "2b".repeat(32),
  CRON_SECRET: "3c".repeat(32),
};
const problemsOf = (change: object) => {
  try {
    readEnvironment({ ...vercel, ...change });
    return [];
  } catch (error) {
    return (error as EnvironmentError).problems;
  }
};

describe("o ambiente que a hospedagem entrega", () => {
  it("fora dela nada muda", () => {
    const env = { DATABASE_URL: OWNER };
    expect(fromHosting(env)).toBe(env);
  });

  it("o produto entra com o papel da aplicação e confere com quem está falando, nunca como dono", () => {
    expect(readEnvironment(vercel)).toMatchObject({
      site: "https://agenda-peso.vercel.app",
      isSecure: true,
      databaseUrl: APPLICATION,
      trustsProxy: true,
      showcase: null,
    });
  });

  it("um endereço próprio vale mais que o da hospedagem", () => {
    expect(readEnvironment({ ...vercel, APP_URL: "https://agendapeso.com.br" }).site).toBe("https://agendapeso.com.br");
  });

  it("sem banco ligado ou com senha de papel fraca, diz o que falta", () => {
    expect(problemsOf({ DATABASE_URL_UNPOOLED: undefined })).toContain("Falta DATABASE_URL.");
    expect(problemsOf({ APP_DATABASE_PASSWORD: "curta'; drop" }).join()).toContain("APP_DATABASE_PASSWORD");
  });

  it("a vitrine pede o dono do banco e uma senha de painel que não é a do repositório", () => {
    const showcase = { SHOWCASE: "1", STAFF_PASSWORD: "uma senha só deste site" };
    expect(readEnvironment({ ...vercel, ...showcase }).showcase?.staffPassword).toBe(showcase.STAFF_PASSWORD);
    expect(problemsOf({ SHOWCASE: "1" }).join()).toContain("STAFF_PASSWORD");
    expect(problemsOf({ ...showcase, STAFF_PASSWORD: "uma mesa perto da janela" }).join()).toContain("STAFF_PASSWORD");
  });
});
