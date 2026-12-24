import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PAPER, SHADE, SHADE_CEILING, TIME, settle } from "@/design/tokens";

const css = readFileSync("src/design/tokens.css", "utf8");
const [shadeCss = "", paperCss = ""] = [
  css.slice(0, css.indexOf("@media")),
  css.slice(css.indexOf('[data-surface="paper"]')),
];

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const declared = (source: string, name: string) => source.match(new RegExp(`--${name}: ([^;]+);`))?.[1];

function luminance(hex: string): number {
  const channel = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [high = 0, low = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

describe("tokens", () => {
  it.each(Object.entries(SHADE))("CSS e TS concordam em %s na pedra", (name, value) => {
    expect(declared(shadeCss, kebab(name))).toBe(value);
  });

  it.each(Object.entries(PAPER))("CSS e TS concordam em %s no papel", (name, value) => {
    expect(declared(paperCss, kebab(name))).toBe(value);
  });

  it.each(Object.entries(TIME))("CSS e TS concordam na duração %s", (name, value) => {
    expect(declared(shadeCss, `time-${kebab(name)}`)).toBe(`${value}ms`);
  });
});

describe("contraste", () => {
  it.each(["ink", "inkSoft", "inkQuiet", "markText", "alert"] as const)(
    "%s passa de 4,5:1 no ponto mais claro da sombra",
    (name) => {
      expect(contrast(SHADE[name], SHADE_CEILING)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(["ink", "inkSoft", "inkQuiet", "markText", "alert"] as const)("%s passa de 4,5:1 no papel", (name) => {
    expect(contrast(PAPER[name], PAPER.ground)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PAPER[name], PAPER.groundNear)).toBeGreaterThanOrEqual(4.5);
  });

  it("latão passa de 3:1 como desenho e de 4,5:1 embaixo de texto", () => {
    expect(contrast(SHADE.mark, SHADE_CEILING)).toBeGreaterThanOrEqual(3);
    expect(contrast(PAPER.mark, PAPER.ground)).toBeGreaterThanOrEqual(3);
    expect(contrast(SHADE.onMark, SHADE.mark)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(PAPER.onMark, PAPER.mark)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("assentar", () => {
  it("sai de 0, passa um pouco do lugar e para em 1", () => {
    const path = Array.from({ length: 101 }, (_, i) => settle(i / 100));
    expect(path[0]).toBe(0);
    expect(path[100]).toBe(1);
    expect(Math.max(...path)).toBeGreaterThan(1.05);
    expect(Math.max(...path)).toBeLessThan(1.12);
  });
});
