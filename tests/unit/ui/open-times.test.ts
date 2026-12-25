import { describe, expect, test } from "vitest";
import { byPeriod, strip } from "@/features/ui/open-times";
import { options } from "../booking/sample";

describe("a faixa de dias", () => {
  const shown = strip(options.kinds[0]!.days);
  test("vai do primeiro livre ao último, só com os dias da semana em que se atende", () => {
    expect(shown.map(({ day }) => day.slice(8))).toEqual(["30", "31", "01", "04", "06", "07", "08"]);
  });
  test("sem dia nenhum, não há faixa", () => expect(strip([])).toEqual([]));
  test("dia sem vaga fica no lugar dele, apagado", () => {
    expect(shown.filter(({ isFree }) => !isFree).map(({ day }) => day.slice(8))).toEqual(["01", "06", "07"]);
  });
});

test("até doze horas, uma lista só; daí em diante, manhã, tarde e noite", () => {
  const many = Array.from({ length: 24 }, (_, index) => 480 + index * 30);
  expect(byPeriod(many.slice(0, 12))).toHaveLength(1);
  expect(byPeriod(many).map(({ label, starts }) => [label, starts[0]])).toEqual([
    ["Manhã", 480],
    ["Tarde", 720],
    ["Noite", 1080],
  ]);
  expect(byPeriod(many).flatMap(({ starts }) => starts)).toEqual(many);
});
