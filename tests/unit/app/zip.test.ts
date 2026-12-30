import { crc32 } from "node:zlib";
import { expect, test } from "vitest";
import { zip } from "@/infrastructure/zip";

const text = new TextEncoder();

/** Lê pelo índice do fim, como faz quem abre um ZIP de verdade. */
function unpack(bytes: Uint8Array) {
  const file = Buffer.from(bytes);
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  let at = file.readUInt32LE(end + 16);
  return Array.from({ length: file.readUInt16LE(end + 10) }, () => {
    expect(file.readUInt32LE(at)).toBe(0x02014b50);
    const [sum, size] = [file.readUInt32LE(at + 16), file.readUInt32LE(at + 24)];
    const nameLength = file.readUInt16LE(at + 28);
    const name = file.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    const place = file.readUInt32LE(at + 42);
    expect(file.readUInt32LE(place)).toBe(0x04034b50);
    const start = place + 30 + file.readUInt16LE(place + 26);
    const content = file.subarray(start, start + size);
    expect(crc32(content)).toBe(sum);
    at += 46 + nameLength;
    return { name, content: content.toString("utf8") };
  });
}

test("o que entra sai igual, com nome acentuado e arquivo vazio", () => {
  const files = [
    { name: "ficha.pdf", content: "%PDF-1.7 e o resto" },
    { name: "anotações.json", content: JSON.stringify({ texto: "pão de queijo" }) },
    { name: "vazio.txt", content: "" },
  ];
  expect(unpack(zip.pack(files.map(({ name, content }) => ({ name, content: text.encode(content) }))))).toEqual(files);
  expect(unpack(zip.pack([]))).toEqual([]);
});
