import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

const CANDIDATES = ["/usr/lib/postgresql/16/bin/pg_dump", "/opt/homebrew/opt/postgresql@16/bin/pg_dump"];

/** A cópia inteira do banco, como quem levou o backup a veria. */
export function dumpDatabase(url: string): string {
  const command = CANDIDATES.find(existsSync) ?? "pg_dump";
  return execFileSync(command, ["--inserts", url], { encoding: "utf8", maxBuffer: 1 << 28 });
}

/** O trecho como texto e em cada forma em que um descuido o gravaria. */
export function waysToWrite(text: string): string[] {
  const bytes = Buffer.from(text);
  // O base64 muda conforme a posição do trecho. O miolo das três posições pega qualquer uma.
  const inBase64 = [0, 1, 2].map((shift) =>
    Buffer.concat([Buffer.alloc(shift), bytes])
      .toString("base64")
      .slice(4, -4),
  );
  // Pedaço curto demais apareceria por acaso.
  return [
    text,
    JSON.stringify(text).slice(1, -1),
    bytes.toString("hex"),
    ...inBase64.filter((form) => form.length > 8),
  ];
}
