import { execFile } from "node:child_process";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import type { ICruiseResult } from "dependency-cruiser";
import { afterEach, beforeEach, expect, test } from "vitest";

const run = promisify(execFile);
const repository = resolve(import.meta.dirname, "../../..");

/** Um repositório de mentira, com as regras de verdade: nada proibido entra em `src`, nem por um segundo. */
let copy: string;

beforeEach(async () => {
  copy = await mkdtemp(join(tmpdir(), "layers-"));
  for (const name of ["node_modules", "tsconfig.json", ".dependency-cruiser.cjs"]) {
    await symlink(join(repository, name), join(copy, name));
  }
});

afterEach(() => rm(copy, { recursive: true, force: true }));

async function write(files: Record<string, string>) {
  for (const [path, source] of Object.entries(files)) {
    await mkdir(join(copy, dirname(path)), { recursive: true });
    await writeFile(join(copy, path), source);
  }
}

const depcruise = (...options: string[]) =>
  run(
    join(repository, "node_modules/.bin/depcruise"),
    ["--config", ".dependency-cruiser.cjs", ...options, "src", "demo"],
    { cwd: copy, maxBuffer: 1 << 26 },
  );

async function violations() {
  const { stdout } = await depcruise("--output-type", "json");
  const { summary } = JSON.parse(stdout) as ICruiseResult;
  return summary.violations.map(({ rule, from }) => `${rule.name}: ${from}`).sort();
}

const legal = {
  "src/domain/scheduling/slots.ts": "export const step = 30; export type Step = number;",
  "src/content/booking.ts": `import type { Step } from "@/domain/scheduling/slots"; export const step: Step = 1;`,
  "src/design/symbol.ts": `import { createElement } from "react"; export const symbol = createElement("svg");`,
  "src/application/contracts/index.ts": `export type { Step } from "@/domain/scheduling/slots";`,
  "src/application/ports/index.ts": `export type { Step } from "@/domain/scheduling/slots";`,
  "src/application/booking/book.ts": `import { z } from "zod"; import { step } from "@/domain/scheduling/slots"; export const book = z.literal(step);`,
  "src/infrastructure/security/cipher.ts": `import { randomBytes } from "node:crypto"; export const cipher = randomBytes;`,
  "src/infrastructure/memory/store.ts": `import { book } from "@/application/booking/book"; export const store = book;`,
  "src/features/ui/button.ts": `import { useState } from "react"; export const button = useState;`,
  "src/features/booking/index.ts": `import { button } from "@/features/ui/button"; import type { Step } from "@/application/contracts"; export const screen = (_: Step) => button;`,
  "src/app/page.ts": `import { cipher } from "@/infrastructure/security/cipher"; import { screen } from "@/features/booking"; export default [cipher, screen];`,
  "demo/main.ts": `import { store } from "@/infrastructure/memory/store"; import { screen } from "@/features/booking"; export default [store, screen];`,
};

test("aceita o caminho certo entre as camadas", async () => {
  await write(legal);
  await expect(depcruise()).resolves.toBeDefined();
});

test("um atalho só já faz o comando falhar", async () => {
  await write({ ...legal, "src/features/intake/uses-next.ts": `import "next/link";` });
  await expect(depcruise()).rejects.toMatchObject({ code: 1 });
});

test("acusa cada atalho proibido", async () => {
  await write(legal);
  await write({
    "src/domain/scheduling/uses-zod.ts": `import "zod";`,
    "src/domain/scheduling/uses-port.ts": `import type { Step } from "@/application/ports"; export type S = Step;`,
    "src/content/runs-rule.ts": `import { step } from "@/domain/scheduling/slots"; export const s = step;`,
    "src/design/reads-text.ts": `import "@/content/booking";`,
    "src/application/booking/uses-node.ts": `import "node:crypto";`,
    "src/application/booking/uses-adapter.ts": `import "@/infrastructure/security/cipher";`,
    "src/application/contracts/leaks-port.ts": `import type { Step } from "@/application/ports"; export type S = Step;`,
    "src/application/booking/uses-intake.ts": `import { sent } from "../intake/sent"; export const used = sent;`,
    "src/application/intake/sent.ts": `import { book } from "../booking/book"; export const sent = book;`,
    "src/infrastructure/memory/uses-node.ts": `import "node:crypto";`,
    "src/infrastructure/security/uses-screen.ts": `import "@/features/booking";`,
    "src/features/intake/uses-next.ts": `import "next/link";`,
    "src/features/intake/uses-case.ts": `import "@/application/booking/book";`,
    "src/features/intake/uses-adapter.ts": `import "@/infrastructure/memory/store";`,
    "src/features/intake/uses-other-screen.ts": `import "@/features/booking";`,
    "src/features/intake/missing.ts": `import "./nowhere";`,
    "src/features/intake/cycle-a.ts": `import { b } from "./cycle-b"; export const a = () => b;`,
    "src/features/intake/cycle-b.ts": `import { a } from "./cycle-a"; export const b = () => a;`,
    "demo/uses-server.ts": `import "@/infrastructure/security/cipher";`,
  });
  expect(await violations()).toEqual([
    "application-knows-only-ports: src/application/booking/uses-adapter.ts",
    "application-knows-only-ports: src/application/booking/uses-node.ts",
    "content-takes-only-types: src/content/runs-rule.ts",
    "contracts-stand-alone: src/application/contracts/leaks-port.ts",
    "demo-never-reaches-node: demo/uses-server.ts",
    "design-is-data: src/design/reads-text.ts",
    "domain-is-pure: src/domain/scheduling/uses-port.ts",
    "domain-is-pure: src/domain/scheduling/uses-zod.ts",
    "features-stay-apart: src/features/intake/uses-other-screen.ts",
    "features-talk-to-contracts: src/features/intake/uses-adapter.ts",
    "features-talk-to-contracts: src/features/intake/uses-case.ts",
    "features-without-next: src/features/intake/uses-next.ts",
    "infrastructure-has-no-screen: src/infrastructure/security/uses-screen.ts",
    "no-cycles: src/features/intake/cycle-a.ts",
    "no-missing-imports: src/features/intake/missing.ts",
    "runs-in-the-browser: src/infrastructure/memory/uses-node.ts",
    "use-cases-in-one-direction: src/application/booking",
    "use-cases-in-one-direction: src/application/intake",
    // A volta aqui é a de src/domain/scheduling/uses-port.ts.
    "use-cases-in-one-direction: src/application/ports",
  ]);
});
