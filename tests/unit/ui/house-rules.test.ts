import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";

const FOLDER = "src/features/ui";
const files = readdirSync(FOLDER).map((name) => ({ name, text: readFileSync(`${FOLDER}/${name}`, "utf8") }));
/** Em contraste forçado, contorno é o que resta para mostrar forma. */
const withoutForced = (css: string) => css.replace(/@media \(forced-colors: active\) \{[\s\S]*?\n\}/g, "");
const breaking = (extension: RegExp, rule: RegExp) =>
  files.filter(({ name, text }) => extension.test(name) && rule.test(withoutForced(text))).map(({ name }) => name);

describe("nada com cara de biblioteca pronta", () => {
  test.each([
    ["sombra", /box-shadow|text-shadow|drop-shadow/],
    ["vidro", /backdrop-filter/],
    ["letra cortada em gradiente", /background-clip/],
    ["maiúscula forçada", /text-transform/],
    ["caixa de quatro lados", /border:(?!\s*(?:0|none))/],
    // Só o canto da casa e a bolinha.
    ["canto de cartão", /border-radius:(?!\s*(?:var\(--corner\)|inherit|0;|50%))/],
  ])("nenhum estilo com %s", (_, rule) => {
    expect(breaking(/\.css$/, rule)).toEqual([]);
  });

  test("nenhuma janela por cima nem calendário do navegador", () => {
    expect(breaking(/\.tsx$/, /<dialog|role="dialog"|type="date"|type="time"|<select/)).toEqual([]);
  });
});

test("nenhum texto fixo: o que se lê vem de quem usa", () => {
  expect(breaking(/\.tsx$/, /aria-label="|placeholder="/)).toEqual([]);
});

test("nenhum arquivo passa de 200 linhas", () => {
  expect(files.filter(({ text }) => text.trimEnd().split("\n").length > 200).map(({ name }) => name)).toEqual([]);
});
