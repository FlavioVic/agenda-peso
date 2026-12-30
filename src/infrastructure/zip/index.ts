import type { Archive } from "@/application/ports";

/*
 * O formato ZIP, sem comprimir: os PDFs já vêm comprimidos e o resto é pequeno. Roda também no navegador, onde não há
 * a biblioteca do Node. Referência: APPNOTE.TXT da PKWARE, seções 4.3.7, 4.3.12 e 4.3.16.
 */

const VERSION = 20;
/** Os nomes estão em UTF-8. */
const UTF8 = 1 << 11;
/** 1º de janeiro de 1980, o zero do formato. A data de verdade está nos nomes e dentro dos arquivos. */
const NO_DATE = (1 << 5) | 1;

const text = new TextEncoder();

export const zip: Archive = {
  pack(files) {
    const local: Uint8Array[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;
    for (const { name, content } of files) {
      const label = text.encode(name);
      const common = [
        ...[u16(VERSION), u16(UTF8), u16(0), u16(0), u16(NO_DATE)],
        ...[u32(crc32(content)), u32(content.length), u32(content.length), u16(label.length), u16(0)],
      ];
      const entry = join([u32(0x04034b50), ...common, label, content]);
      const place = [u16(0), u16(0), u16(0), u32(0), u32(offset)];
      central.push(join([u32(0x02014b50), u16(VERSION), ...common, ...place, label]));
      local.push(entry);
      offset += entry.length;
    }
    const directory = join(central);
    const amount = u16(files.length);
    const end = [u16(0), u16(0), amount, amount, u32(directory.length), u32(offset), u16(0)];
    return join([...local, directory, u32(0x06054b50), ...end]);
  },
};

const u16 = (value: number) => Uint8Array.of(value & 0xff, (value >>> 8) & 0xff);
const u32 = (value: number) => join([u16(value & 0xffff), u16(value >>> 16)]);

function join(parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

const TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

function crc32(content: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of content) crc = (crc >>> 8) ^ TABLE[(crc ^ byte) & 0xff]!;
  return (crc ^ 0xffffffff) >>> 0;
}
