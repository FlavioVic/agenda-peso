import { spawn } from "node:child_process";
import { resolve } from "node:path";

const repository = resolve(import.meta.dirname, "../../..");

export interface ScriptRun {
  code: number | null;
  output: string;
}

/** Um processo de verdade, só com as variáveis dadas. `input` chega como se alguém tivesse digitado. */
export const runScript = (
  name: string,
  { env = {}, input = "", options = [] }: { env?: Record<string, string>; input?: string; options?: string[] } = {},
) =>
  new Promise<ScriptRun>((done) => {
    const script = spawn(resolve(repository, "node_modules/.bin/tsx"), [`scripts/${name}.ts`, ...options], {
      cwd: repository,
      env: { PATH: process.env.PATH, NODE_ENV: "test", ...env },
    });
    let output = "";
    script.stdout.on("data", (text) => (output += text));
    script.stderr.on("data", (text) => (output += text));
    script.on("close", (code) => done({ code, output }));
    // O script pode terminar antes de ler.
    script.stdin.on("error", () => {});
    script.stdin.end(input);
  });
