import { describe, expect, it } from "vitest";
import { addDays, fromInstant, isDay, minutesUntil, mondayOf, parseTime, toInstant } from "@/domain/scheduling/time";

describe("datas do consultório", () => {
  it("converte entre horário de São Paulo e instante", () => {
    const instant = toInstant("2027-03-15", 8 * 60 + 30);
    expect(instant.toISOString()).toBe("2027-03-15T11:30:00.000Z");
    expect(fromInstant(instant)).toEqual({ day: "2027-03-15", minutes: 510 });
  });

  it("usa o dia de São Paulo mesmo quando em UTC já virou", () => {
    expect(fromInstant(new Date("2027-03-16T01:00:00Z"))).toEqual({ day: "2027-03-15", minutes: 22 * 60 });
  });

  it("respeita o horário de verão de quando ele existia", () => {
    expect(toInstant("2018-12-10", 8 * 60).toISOString()).toBe("2018-12-10T10:00:00.000Z");
  });

  it("aceita 24:00 como fim do dia", () => {
    expect(toInstant("2027-03-15", 1440)).toEqual(toInstant("2027-03-16", 0));
  });

  it("soma dias atravessando mês e ano", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  });

  it("acha a segunda-feira da semana, inclusive a partir do domingo", () => {
    expect(mondayOf("2027-03-17")).toBe("2027-03-15");
    expect(mondayOf("2027-03-21")).toBe("2027-03-15");
  });

  it("recusa datas e horas que não existem", () => {
    expect(isDay("2027-02-30")).toBe(false);
    expect(isDay("15/03/2027")).toBe(false);
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("08:05")).toBe(485);
  });

  it("conta os minutos até um horário", () => {
    const now = toInstant("2027-03-15", 600);
    expect(minutesUntil("2027-03-15", 660, now)).toBe(60);
    expect(minutesUntil("2027-03-14", 600, now)).toBe(-1440);
  });
});
