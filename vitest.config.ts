import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const resolve = {
  alias: {
    "@": local("./src"),
    // Fora do Next, este pacote lança ao ser importado. Os testes rodam no servidor, onde ele é vazio.
    "server-only": local("./node_modules/server-only/empty.js"),
  },
};

export default defineConfig({
  test: {
    coverage: { provider: "v8", include: ["src/**/*.{ts,tsx}"], reporter: ["text"] },
    projects: [
      { resolve, test: { name: "unit", include: ["tests/unit/**/*.test.{ts,tsx}"] } },
      {
        resolve,
        test: {
          name: "db",
          include: ["tests/db/**/*.test.ts"],
          // Os arquivos dividem o mesmo banco.
          fileParallelism: false,
          env: {
            TEST_DATABASE_URL:
              process.env.TEST_DATABASE_URL ?? "postgres://agenda_peso:agenda_peso@127.0.0.1:5433/ap_test",
          },
        },
      },
    ],
  },
});
