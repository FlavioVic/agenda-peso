import { describe, expect, it } from "vitest";
import { easterSunday, nationalHolidays } from "@/domain/scheduling/holidays";
import { weekdayOf } from "@/domain/scheduling/time";

describe("feriados nacionais", () => {
  it.each([
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2027, "2027-03-28"],
    [2028, "2028-04-16"],
    [2038, "2038-04-25"],
  ])("a Páscoa de %i cai em %s", (year, day) => expect(easterSunday(year)).toBe(day));

  it("em qualquer ano a Páscoa é um domingo entre 22 de março e 25 de abril", () => {
    for (let year = 2024; year < 2124; year++) {
      const easter = easterSunday(year);
      expect(weekdayOf(easter)).toBe(0);
      expect(easter >= `${year}-03-22` && easter <= `${year}-04-25`).toBe(true);
    }
  });

  it("são dez, em ordem, com a Sexta-feira Santa e o 20 de novembro", () => {
    const holidays = nationalHolidays(2027);
    expect(holidays.map(({ fromDay }) => fromDay)).toEqual([
      "2027-01-01",
      "2027-03-26",
      "2027-04-21",
      "2027-05-01",
      "2027-09-07",
      "2027-10-12",
      "2027-11-02",
      "2027-11-15",
      "2027-11-20",
      "2027-12-25",
    ]);
  });

  it("já saem como bloqueio de dia inteiro", () => {
    expect(nationalHolidays(2027)[1]).toEqual({
      fromDay: "2027-03-26",
      toDay: "2027-03-26",
      start: 0,
      end: 1440,
      reason: "Sexta-feira Santa",
      source: "holiday",
    });
  });
});
