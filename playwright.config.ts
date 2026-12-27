import { defineConfig } from "@playwright/test";
import { DEMO_URL } from "./tests/e2e/support/demo-server";
import { COMPUTER, PHONE } from "./tests/e2e/support/screens";

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/support/prepare.ts",
  fullyParallel: true,
  // Teste que só passa na segunda vez é teste quebrado.
  retries: 0,
  workers: process.env.CI ? 2 : 3,
  forbidOnly: Boolean(process.env.CI),
  reporter: [["list"]],
  // A máquina do GitHub tem dois processadores e nenhuma placa de vídeo.
  timeout: process.env.CI ? 120_000 : 60_000,
  expect: { timeout: process.env.CI ? 20_000 : 10_000 },
  use: {
    browserName: "chromium",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    // O movimento da mesa se confere em `stage.spec.ts`. Nas outras histórias ele só faria demorar mais.
    contextOptions: { reducedMotion: "reduce" },
    // Nem a luz: sem placa de vídeo o processador a pintaria, e a história viraria teste de paciência. Fica o pôster.
    launchOptions: { args: ["--disable-3d-apis"] },
    actionTimeout: process.env.CI ? 20_000 : 10_000,
    navigationTimeout: 20_000,
    trace: "off",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "celular", testDir: "tests/e2e/patient", use: PHONE },
    { name: "computador", testDir: "tests/e2e/staff", use: COMPUTER },
    { name: "demonstracao", testDir: "tests/e2e/demo", use: { ...COMPUTER, baseURL: DEMO_URL } },
  ],
});
