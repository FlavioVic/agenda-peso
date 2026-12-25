import { execFileSync } from "node:child_process";
import { existsSync, globSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createModelDatabase } from "./database";
import { serveDemo } from "./demo-server";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const SOURCES = ["src/**", "demo/*", "demo/ui-lab/*", "public/**", "next.config.ts", "package-lock.json"];

/** Antes de tudo, uma vez: o que está no disco vira os dois produtos montados, e o banco nasce em dia. */
export default async function prepare() {
  if (!process.env.E2E_DATABASE_URL) run("bash", "scripts/dev-db.sh");
  if (isStale(".next/BUILD_ID")) run("npm", "run", "build");
  if (isStale("demo/dist/index.html")) run("npm", "run", "demo:build");
  await createModelDatabase();
  return serveDemo();
}

const run = (command: string, ...args: string[]) =>
  execFileSync(command, args, { cwd: ROOT, stdio: ["ignore", "ignore", "inherit"] });

/** Teste sobre programa velho passa ou falha pelo motivo errado. */
function isStale(built: string) {
  if (!existsSync(`${ROOT}${built}`)) return true;
  const builtAt = statSync(`${ROOT}${built}`).mtimeMs;
  return globSync(SOURCES, { cwd: ROOT }).some((file) => statSync(`${ROOT}${file}`).mtimeMs > builtAt);
}
