import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL("./src", import.meta.url)) };
const env = { INTAKE_ENCRYPTION_KEY: "1f".repeat(32) };

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: "unit", include: ["tests/unit/**/*.test.ts"], env } },
      {
        resolve: { alias },
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          // Os arquivos dividem o mesmo banco de teste.
          fileParallelism: false,
          env: {
            ...env,
            DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://agenda_peso:agenda_peso@localhost:5432/agenda_peso_test",
          },
        },
      },
    ],
  },
});
