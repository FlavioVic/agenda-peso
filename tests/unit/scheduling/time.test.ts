import { describe, expect, it } from "vitest";
import {
  addDays,
  addMinutes,
  ageOn,
  compareSlots,
  daysBetween,
  instantOf,
  isDay,
  mondayOf,
  slotAt,
  weekdayOf,
} from "@/domain/scheduling/time";

describe("dia civil", () => {
  it.each([
    ["2027-03-15", true],
    ["2028-02-29", true],
    ["2027-02-29", false],
    ["2027-02-30", false],
    ["2027-13-01", false],
    ["2027-3-15", false],
    ["15/03/2027", false],
    ["2027-03-15T10:00", false],
    ["", false],
    [20270315, false],
    [null, false],
    // O Postgres não tem ano zero, e perto do fim da escala somar dias passa de 9999.
    ["0000-01-01", false],
    ["1899-12-31", false],
    ["1900-01-01", true],
    ["2199-12-31", true],
    ["2200-01-01", false],
    ["9999-12-31", false],
  ])("%s é um dia? %s", (value, expected) => expect(isDay(value)).toBe(expected));

  it("soma dias atravessando mês, ano e 29 de fevereiro", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });

  it("conta os dias entre duas datas, inclusive na virada do ano", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetween("2027-01-02", "2026-12-30")).toBe(-3);
  });

  it("começa a semana na segunda, inclusive a partir do domingo", () => {
    expect(weekdayOf("2027-03-14")).toBe(0);
    expect(mondayOf("2027-03-14")).toBe("2027-03-08");
    expect(mondayOf("2027-03-15")).toBe("2027-03-15");
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
  });
});

describe("idade", () => {
  it.each([
    ["2008-12-24", "2026-12-23", 17],
    ["2008-12-24", "2026-12-24", 18],
    ["2008-02-29", "2026-02-28", 17],
    ["2008-02-29", "2026-03-01", 18],
    ["2008-02-29", "2028-02-29", 20],
    ["2026-12-24", "2026-12-24", 0],
  ])("quem nasceu em %s tem, em %s, %i anos", (birth, today, age) => expect(ageOn(birth, today)).toBe(age));
});

describe("fuso do consultório", () => {
  it("vai e volta entre o relógio da parede e o momento exato", () => {
    const slot = { day: "2027-03-15", start: 510 };
    expect(instantOf(slot)).toBe("2027-03-15T11:30:00.000Z");
    expect(slotAt("2027-03-15T11:30:00.000Z")).toEqual(slot);
  });

  it("usa o dia de São Paulo mesmo quando em Londres já virou, inclusive no ano novo", () => {
    expect(slotAt("2027-03-16T01:00:00.000Z")).toEqual({ day: "2027-03-15", start: 1320 });
    expect(slotAt("2027-01-01T02:59:59.999Z")).toEqual({ day: "2026-12-31", start: 1439 });
    expect(slotAt("2027-01-01T03:00:00.000Z")).toEqual({ day: "2027-01-01", start: 0 });
  });

  it("aceita 24h como o fim do dia", () => {
    expect(instantOf({ day: "2026-12-31", start: 1440 })).toBe(instantOf({ day: "2027-01-01", start: 0 }));
  });

  it("acompanha o horário de verão de quando ele existia, até na madrugada da troca", () => {
    expect(instantOf({ day: "2018-12-10", start: 480 })).toBe("2018-12-10T10:00:00.000Z");
    expect(instantOf({ day: "2018-11-04", start: 120 })).toBe("2018-11-04T04:00:00.000Z");
  });

  it("soma minutos a um momento", () => {
    expect(addMinutes("2026-12-31T23:30:00.000Z", 60)).toBe("2027-01-01T00:30:00.000Z");
    expect(addMinutes("2027-01-01T00:30:00.000Z", -1440)).toBe("2026-12-31T00:30:00.000Z");
  });

  it("ordena por dia e depois por hora", () => {
    const slots = [
      { day: "2027-01-02", start: 480 },
      { day: "2027-01-01", start: 900 },
      { day: "2027-01-01", start: 60 },
    ];
    expect(slots.sort(compareSlots).map(({ day, start }) => `${day} ${start}`)).toEqual([
      "2027-01-01 60",
      "2027-01-01 900",
      "2027-01-02 480",
    ]);
  });
});
