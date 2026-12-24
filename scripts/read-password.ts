import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { text } from "node:stream/consumers";

export const PASSWORD_RULE =
  'A senha precisa ter de 15 a 128 letras, sem "agendapeso", sem "nutri" e sem a mesma letra quatro vezes seguidas.';

/**
 * Da entrada, nunca da linha de comando: ela fica no histórico do terminal e na lista de processos.
 * No terminal, a senha não aparece enquanto se digita e é pedida duas vezes.
 */
export async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) return (await text(process.stdin)).replace(/\r?\n$/, "");
  const first = await askHidden("Senha nova: ");
  if (first !== (await askHidden("De novo: "))) throw new Error("As duas não são iguais.");
  return first;
}

async function askHidden(question: string): Promise<string> {
  process.stderr.write(question);
  const nowhere = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({ input: process.stdin, output: nowhere, terminal: true });
  try {
    return await prompt.question("");
  } finally {
    prompt.close();
    process.stderr.write("\n");
  }
}
