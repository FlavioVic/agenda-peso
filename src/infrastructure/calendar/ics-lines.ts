const LINE_BYTES = 75;
const encoder = new TextEncoder();

/** RFC 5545, 3.3.11. Quebra de linha vira `\n` escrito; os outros caracteres de controle não podem existir. */
export const escapeText = (text: string): string =>
  text
    .replace(/[\\;,]/g, "\\$&")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[^\P{Cc}\t]/gu, "");

/** RFC 5545, 3.1: no máximo 75 bytes por linha, e a continuação começa com um espaço, que também conta. */
export function fold(line: string): string {
  let folded = "";
  let bytes = 0;
  // `for of` anda por caractere inteiro, então a dobra nunca parte um acento ou um emoji.
  for (const character of line) {
    const size = encoder.encode(character).length;
    if (bytes + size > LINE_BYTES) {
      folded += "\r\n ";
      bytes = 1;
    }
    folded += character;
    bytes += size;
  }
  return folded;
}

export const toFile = (lines: string[]): string => lines.map((line) => `${fold(line)}\r\n`).join("");
