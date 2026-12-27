import { describe, expect, test } from "vitest";
import { FIELDS } from "@/domain/intake/fields";
import { sheetLight } from "@/features/staff/shell/daylight";
import { splitCalm } from "@/features/staff/visit/calm";
import { minutesUntil, progressOf } from "@/features/staff/visit/timing";

const visit = { day: "2027-01-12", start: 600, end: 660, status: "confirmed" as const };
const at = (start: number, day = "2027-01-12") => ({ day, start });

describe("quanto falta e quanto já passou da consulta", () => {
  test("antes conta para trás, durante vira parte do tempo dela, e depois não diz nada", () => {
    expect(minutesUntil(visit, at(560))).toBe(40);
    expect(progressOf(visit, at(560))).toBeNull();
    expect(progressOf(visit, at(600))).toBeCloseTo(0);
    expect(progressOf(visit, at(645))).toBe(0.75);
    expect(progressOf(visit, at(660))).toBeNull();
  });

  test("em outro dia, ou quando a pessoa não vem, não se conta minuto", () => {
    expect(minutesUntil(visit, at(560, "2027-01-11"))).toBeNull();
    expect(minutesUntil({ ...visit, status: "cancelled" }, at(560))).toBeNull();
  });
});

describe("a folha debaixo da mesma luz da mesa", () => {
  const shade = (minutes: number) => parseInt(sheetLight(minutes).shade);
  const channels = (minutes: number) => sheetLight(minutes).paper.match(/\d+/g)!.map(Number);

  test("a sombra cai para a direita de manhã, some ao meio-dia e meia e cai para a esquerda à tarde", () => {
    expect(shade(480)).toBeGreaterThan(0);
    expect(Math.abs(shade(750))).toBe(0);
    expect(shade(1020)).toBeLessThan(0);
  });

  test("às 17h30 o papel é mais quente que ao meio-dia, e fora do dia fica na luz mais próxima", () => {
    const warmth = (minutes: number) => channels(minutes)[0]! - channels(minutes)[2]!;
    expect(warmth(1050)).toBeGreaterThan(warmth(720) + 20);
    expect(channels(300)).toEqual(channels(420));
    expect(channels(1300)).toEqual(channels(1140));
  });
});

test("só o que é não vai para a linha do fim: silêncio e resposta com conteúdo continuam à vista", () => {
  const row = (fieldId: string, value: string | null) => ({ fieldId, label: fieldId, value }) as never;
  const { telling, calm } = splitCalm([
    row("allergy", FIELDS.allergy.options.no),
    row("exercises", null),
    row("conditions", "Diabetes"),
  ]);
  expect(telling).toEqual([row("exercises", null), row("conditions", "Diabetes")]);
  expect(calm).toBe(`allergy: ${FIELDS.allergy.options.no.toLowerCase()}.`);
});
