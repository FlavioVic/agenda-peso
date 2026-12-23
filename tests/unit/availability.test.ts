import { describe, expect, it } from "vitest";
import { type Agenda, availability, canPatientChange, freeSlots, isFree, type Rules } from "@/domain/scheduling/availability";
import { easterSunday, nationalHolidays } from "@/domain/scheduling/holidays";
import { toInstant } from "@/domain/scheduling/time";

const MONDAY = "2027-03-15";
const rules: Rules = {
  hours: {
    1: [
      { start: 480, end: 720 },
      { start: 810, end: 1080 },
    ],
  },
  bufferMinutes: 0,
  minNoticeMinutes: 120,
  changeNoticeMinutes: 1440,
  horizonDays: 60,
};
const agenda = (change: Partial<Agenda> = {}): Agenda => ({ rules, booked: [], blocks: [], ...change });
const booking = (start: number, end: number, id = "a") => ({ id, day: MONDAY, start, end });
const dayBefore = { now: toInstant("2027-03-14", 600) };

describe("horários livres", () => {
  it("oferece de 30 em 30 minutos dentro do expediente, sem invadir o almoço", () => {
    const slots = freeSlots(agenda(), MONDAY, 60, dayBefore);
    expect(slots).toEqual([480, 510, 540, 570, 600, 630, 660, 810, 840, 870, 900, 930, 960, 990, 1020]);
  });

  it("não oferece nada em dia sem atendimento", () => {
    expect(freeSlots(agenda(), "2027-03-16", 30, dayBefore)).toEqual([]);
  });

  it("tira os horários que encostariam em uma consulta marcada", () => {
    const slots = freeSlots(agenda({ booked: [booking(540, 600)] }), MONDAY, 60, dayBefore);
    expect(slots.slice(0, 2)).toEqual([480, 600]);
  });

  it("aproveita o fim de uma consulta que termina fora da grade", () => {
    const slots = freeSlots(agenda({ booked: [booking(480, 525)] }), MONDAY, 45, dayBefore);
    expect(slots.slice(0, 2)).toEqual([525, 540]);
  });

  it("guarda o intervalo antes e depois de cada consulta", () => {
    const withBuffer = agenda({ rules: { ...rules, bufferMinutes: 15 }, booked: [booking(570, 630)] });
    expect(isFree(withBuffer, MONDAY, { start: 500, end: 555 })).toBe(true);
    expect(isFree(withBuffer, MONDAY, { start: 500, end: 556 })).toBe(false);
    expect(isFree(withBuffer, MONDAY, { start: 644, end: 674 })).toBe(false);
    expect(freeSlots(withBuffer, MONDAY, 60, dayBefore).slice(0, 2)).toEqual([480, 645]);
  });

  it("respeita bloqueios de vários dias só na faixa bloqueada", () => {
    const blocked = agenda({ blocks: [{ fromDay: "2027-03-10", toDay: "2027-03-20", start: 480, end: 1000 }] });
    expect(freeSlots(blocked, MONDAY, 30, dayBefore)).toEqual([1020, 1050]);
  });

  it("aplica a antecedência mínima no limite exato", () => {
    const at = (minutes: number) => freeSlots(agenda(), MONDAY, 60, { now: toInstant(MONDAY, minutes), noticeMinutes: 120 })[0];
    expect(at(480)).toBe(600);
    expect(at(481)).toBe(630);
  });

  it("nunca oferece um horário que já começou, mesmo sem antecedência", () => {
    expect(freeSlots(agenda(), MONDAY, 30, { now: toInstant(MONDAY, 480) })[0]).toBe(510);
  });

  it("ao remarcar, a consulta não conflita consigo mesma", () => {
    const booked = agenda({ booked: [booking(480, 540)] });
    expect(freeSlots(booked, MONDAY, 60, { ...dayBefore, ignoreId: "a" })).toContain(510);
    expect(freeSlots(booked, MONDAY, 60, dayBefore)).not.toContain(510);
  });

  it("todo horário oferecido cabe na agenda, para qualquer duração e intervalo", () => {
    const booked = [booking(495, 540, "a"), booking(600, 650, "b"), booking(870, 890, "c")];
    for (const bufferMinutes of [0, 5, 10, 15, 30]) {
      const current = agenda({ rules: { ...rules, bufferMinutes }, booked });
      for (const duration of [20, 30, 45, 50, 60, 90]) {
        for (const start of freeSlots(current, MONDAY, duration, dayBefore)) {
          const gaps = booked.map((item) => Math.max(item.start - (start + duration), start - item.end));
          expect(Math.min(...gaps)).toBeGreaterThanOrEqual(bufferMinutes);
        }
      }
    }
  });

  it("lista só os dias com vaga, até o último dia da janela", () => {
    expect(Object.keys(availability(agenda(), "2027-03-08", 7, 60, { now: toInstant("2027-03-08", 1200) }))).toEqual([MONDAY]);
  });
});

describe("prazo para remarcar ou cancelar", () => {
  it("vale até exatamente 24 horas antes", () => {
    expect(canPatientChange(rules, MONDAY, 600, toInstant("2027-03-14", 600))).toBe(true);
    expect(canPatientChange(rules, MONDAY, 600, toInstant("2027-03-14", 601))).toBe(false);
  });

  it("sem prazo, vale até a consulta começar", () => {
    const free = { ...rules, changeNoticeMinutes: 0 };
    expect(canPatientChange(free, MONDAY, 600, toInstant(MONDAY, 599))).toBe(true);
    expect(canPatientChange(free, MONDAY, 600, toInstant(MONDAY, 600))).toBe(false);
  });
});

describe("feriados", () => {
  it.each([
    [2024, "2024-03-31"],
    [2025, "2025-04-20"],
    [2027, "2027-03-28"],
  ])("calcula a Páscoa de %i", (year, day) => expect(easterSunday(year)).toBe(day));

  it("inclui a Sexta-feira Santa e os feriados fixos, em ordem", () => {
    const holidays = nationalHolidays(2027);
    expect(holidays).toHaveLength(10);
    expect(holidays[1]).toEqual({ day: "2027-03-26", name: "Sexta-feira Santa" });
  });
});
