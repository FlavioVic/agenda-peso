import { expect, test } from "vitest";
import { byPeriod, changeDay, firstDay, strip, withLost, without } from "@/features/appointment/choice";

const days = [
  { day: "2026-12-30", starts: [480, 660] },
  { day: "2027-01-04", starts: [660] },
  { day: "2027-01-06", starts: [540] },
];

test("a hora em que a consulta já está não é oferecida, e o dia que só tinha ela sai", () => {
  expect(without(days, { day: "2026-12-30", start: 660 })[0]).toEqual({ day: "2026-12-30", starts: [480] });
  expect(without(days, { day: "2027-01-04", start: 660 }).map(({ day }) => day)).toEqual(["2026-12-30", "2027-01-06"]);
});

test("abre no dia da consulta, se ainda houver hora nele; senão, no primeiro", () => {
  expect(firstDay(days, "2027-01-04")).toBe("2027-01-04");
  expect(firstDay(days, "2027-01-05")).toBe("2026-12-30");
  expect(firstDay([], "2027-01-05")).toBeNull();
});

test("trocar de dia guarda a hora que existe nos dois", () => {
  expect(changeDay(days, { day: "2026-12-30", start: 660 }, "2027-01-04")).toEqual({ day: "2027-01-04", start: 660 });
  expect(changeDay(days, { day: "2026-12-30", start: 660 }, "2027-01-06").start).toBeNull();
});

test("a hora perdida volta ao lugar dela, mesmo quando o dia inteiro sumiu", () => {
  expect(withLost(days, [{ day: "2026-12-30", start: 540 }])[0]?.starts).toEqual([480, 540, 660]);
  const lost = withLost(days, [{ day: "2027-01-05", start: 600 }]);
  expect(lost.map(({ day }) => day)).toEqual(["2026-12-30", "2027-01-04", "2027-01-05", "2027-01-06"]);
  expect(withLost(days, [{ day: "2026-12-30", start: 660 }])).toEqual(days);
});

test("a faixa mostra apagado o dia de atendimento sem vaga, e esconde o que nunca abre", () => {
  expect(strip(days).map(({ day, isFree }) => [day, isFree])).toEqual([
    ["2026-12-30", true],
    ["2027-01-04", true],
    ["2027-01-06", true],
  ]);
  expect(strip([...days, { day: "2027-01-11", starts: [480] }]).map(({ day }) => day)).toContain("2027-01-11");
  expect(strip([])).toEqual([]);
});

test("manhã, tarde e noite só aparecem em dia cheio", () => {
  expect(byPeriod([480, 780])).toEqual([{ label: "", starts: [480, 780] }]);
  const full = Array.from({ length: 20 }, (_, index) => 480 + index * 35);
  expect(byPeriod(full).map(({ label }) => label)).toEqual(["Manhã", "Tarde", "Noite"]);
  expect(byPeriod(full).flatMap(({ starts }) => starts)).toEqual(full);
});
