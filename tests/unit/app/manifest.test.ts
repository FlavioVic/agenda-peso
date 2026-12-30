import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import manifest from "@/app/manifest";
import { config } from "@/proxy";

test("cada ícone da tela inicial existe, tem o tamanho que diz e não passa pelos cabeçalhos de página", () => {
  const { icons = [] } = manifest();
  expect(icons.some(({ purpose }) => purpose === "maskable")).toBe(true);
  for (const { src, sizes } of icons) {
    const file = `public${src}`;
    expect(existsSync(file), file).toBe(true);
    const png = readFileSync(file);
    expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(sizes);
  }
  const matches = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
  expect(["/manifest.webmanifest", "/brand/icon-192.png"].filter(matches)).toEqual([]);
});
