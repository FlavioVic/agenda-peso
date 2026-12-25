import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SHARE_IMAGE } from "@/app/share-image";

const read = (path: string) => readFileSync(path, "utf8");

describe("a imagem do link no WhatsApp", () => {
  it("página que escreve o próprio openGraph leva a imagem junto", () => {
    const pages = globSync("src/app/**/*.tsx").filter((path) => /openGraph\b/.test(read(path)));
    expect(pages.length).toBeGreaterThan(1);
    expect(pages.filter((path) => !read(path).includes("images: [SHARE_IMAGE]"))).toEqual([]);
  });

  it("aponta para o arquivo da raiz, com o mesmo texto e o tamanho de verdade", () => {
    expect(SHARE_IMAGE.alt).toBe(read("src/app/opengraph-image.alt.txt").trim());
    const file = readFileSync(`src/app${SHARE_IMAGE.url}`);
    // Tamanho escrito no quadro do JPEG: marca FF C0 ou FF C2, depois altura e largura.
    const frame = [0xc0, 0xc2].map((mark) => file.indexOf(Buffer.from([0xff, mark, 0x00, 0x11]))).find((at) => at > 0)!;
    expect([file.readUInt16BE(frame + 7), file.readUInt16BE(frame + 5)]).toEqual([
      SHARE_IMAGE.width,
      SHARE_IMAGE.height,
    ]);
  });
});
