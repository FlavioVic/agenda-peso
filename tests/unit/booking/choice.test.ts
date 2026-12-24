import { describe, expect, test } from "vitest";
import {
  byPeriod,
  choose,
  firstChoice,
  kindOf,
  lightOf,
  startsOn,
  strip,
  takenOn,
  withTaken,
} from "@/features/booking/choice";
import { options } from "./sample";

const opened = firstChoice(options);
const later = choose(options, opened, { day: "2026-12-31", start: 660 });

describe("o que já vem escolhido", () => {
  test("o primeiro dia com vaga sim, a hora não", () => {
    expect(opened).toEqual({ kind: "first", mode: "in_person", day: "2026-12-30", start: null });
  });

  test("sem vaga nenhuma não há dia nem hora, e a luz é a da manhã", () => {
    const empty = { ...options, kinds: options.kinds.map((offer) => ({ ...offer, days: [] })) };
    const choice = firstChoice(empty);
    expect(choice).toMatchObject({ day: null, start: null });
    expect(lightOf(choice, kindOf(empty, "first"))).toBe(540);
    expect(strip([])).toEqual([]);
  });
});

describe("um toque muda só o que precisa", () => {
  test("a mesma hora continua escolhida no outro dia, quando existe lá", () => {
    expect(choose(options, later, { day: "2027-01-04" }).start).toBe(660);
    expect(choose(options, later, { day: "2027-01-08" }).start).toBeNull();
  });

  test("retorno só on-line troca o modo e guarda dia e hora", () => {
    expect(choose(options, later, { kind: "return" })).toEqual({
      kind: "return",
      mode: "online",
      day: "2026-12-31",
      start: 660,
    });
  });

  test("dia que não existe no outro tipo leva ao primeiro que existe, sem hora", () => {
    const friday = choose(options, opened, { day: "2027-01-08", start: 720 });
    expect(choose(options, friday, { kind: "return" })).toMatchObject({ day: "2026-12-31", start: null });
  });
});

describe("a luz", () => {
  const offer = kindOf(options, "first");
  test("antes da escolha é a da primeira hora livre do dia; depois, a escolhida", () => {
    expect(lightOf(opened, offer)).toBe(480);
    expect(lightOf(opened, offer, [{ day: "2026-12-30", start: 480 }])).toBe(660);
    expect(lightOf(later, offer)).toBe(660);
  });
});

describe("a faixa de dias", () => {
  const shown = strip(options.kinds[0]!.days);
  test("vai do primeiro livre ao último, só com os dias da semana em que se atende", () => {
    expect(shown.map(({ day }) => day.slice(8))).toEqual(["30", "31", "01", "04", "06", "07", "08"]);
  });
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

describe("a hora que alguém marcou antes", () => {
  const lost = { day: "2026-12-30", start: 660 };
  const without = (starts: number[]) => ({
    ...options,
    kinds: options.kinds.map((offer) => ({
      ...offer,
      days: starts.length ? [{ day: "2026-12-30", starts }] : [{ day: "2027-01-08", starts: [720] }],
    })),
  });

  test("some da agenda nova, mas continua na lista, para aparecer apagada", () => {
    const now = withTaken(without([480, 1050]), [lost]);
    expect(startsOn(kindOf(now, "first"), lost.day)).toEqual([480, 660, 1050]);
    expect(takenOn(lost.day, [lost])).toEqual([660]);
  });

  test("o dia continua aberto, a hora sai, e ela não se escolhe de novo", () => {
    const now = withTaken(without([480, 1050]), [lost]);
    const chosen = { ...opened, start: 660 };
    expect(choose(now, chosen, { start: null }, [lost])).toMatchObject({ day: lost.day, start: null });
    expect(choose(now, chosen, { start: 660 }, [lost]).start).toBeNull();
  });

  test("era a última do dia: o dia fica na faixa, em ordem", () => {
    const now = withTaken(without([]), [lost]);
    expect(now.kinds[0]?.days.map(({ day }) => day)).toEqual(["2026-12-30", "2027-01-08"]);
    expect(choose(now, { ...opened, start: 660 }, { start: null }, [lost]).day).toBe(lost.day);
  });
});
