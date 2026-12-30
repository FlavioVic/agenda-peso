import { expect, test } from "vitest";
import {
  clock,
  dateOf,
  duration,
  fullDate,
  listed,
  longDay,
  datedSlot,
  atClock,
  longSlot,
  nearDay,
  recentSlot,
  shortSlot,
  spokenSlot,
} from "@/content/format";
import { tryAgainAt } from "@/content/system";

const slot = { day: "2027-01-12", start: 630 };

test("dia e hora como se fala", () => {
  expect(longSlot(slot)).toBe("terça, 12 de janeiro, 10h30");
  expect(spokenSlot(slot)).toBe("terça, 12 de janeiro, às 10h30");
  expect(datedSlot(slot)).toBe("terça, 12/1, 10h30");
  expect([atClock(65), atClock(0), atClock(120)]).toEqual(["à 1h05", "às 0h", "às 2h"]);
  expect(shortSlot({ ...slot, start: 540 })).toBe("terça, 9h");
  expect(longDay("2027-05-01")).toBe("sábado, 1º de maio");
  expect(dateOf("2028-02-29")).toBe("29 de fevereiro");
  expect(fullDate("2027-01-12")).toBe("12 de janeiro de 2027");
  expect([clock(0), clock(605), clock(1439)]).toEqual(["0h", "10h05", "23h59"]);
});

test("uma hora é no singular", () => {
  expect(spokenSlot({ ...slot, start: 65 })).toBe("terça, 12 de janeiro, à 1h05");
  expect(tryAgainAt(65)).toBe("Tente de novo à 1h05");
  expect(tryAgainAt(120)).toBe("Tente de novo às 2h");
  expect(tryAgainAt(null)).toBe("Tente de novo mais tarde");
});

test("perto é hoje ou amanhã, inclusive na virada do ano", () => {
  expect(nearDay("2027-01-01", "2026-12-31")).toBe("amanhã");
  expect(nearDay("2027-01-01", "2027-01-01")).toBe("hoje");
  expect(nearDay("2027-01-12", "2027-01-01")).toBe("terça, 12 de janeiro");
});

test("duração sem conta para quem lê", () => {
  expect([40, 60, 90, 120, 1440, 2880].map(duration)).toEqual([
    "40 min",
    "1 hora",
    "1h30",
    "2 horas",
    "24 horas",
    "2 dias",
  ]);
});

test("lista com e no fim", () => {
  expect([listed([]), listed(["leite"]), listed(["leite", "ovo", "soja"])]).toEqual(["", "leite", "leite, ovo e soja"]);
});

test("o que já aconteceu: hoje, ontem ou o dia da semana", () => {
  const today = "2027-01-12";
  expect(recentSlot({ day: today, start: 568 }, today)).toBe("Hoje, 9h28");
  expect(recentSlot({ day: "2027-01-11", start: 505 }, today)).toBe("Ontem, 8h25");
  expect(recentSlot({ day: "2027-01-09", start: 840 }, today)).toBe("Sábado, 14h");
});
