import { describe, expect, it } from "vitest";
import { isOpenToPatient, patientDays, staffDays } from "@/domain/scheduling/availability";
import { nationalHolidays } from "@/domain/scheduling/holidays";
import { agenda, at, block, booked, holiday, MONDAY, moment } from "./sample";

const now = moment("2027-03-12", at(10));
const mondayStarts = (current: ReturnType<typeof agenda>, duration = 60, ignoreId?: string) =>
  staffDays(current, { now, duration, from: MONDAY, days: 1, ...(ignoreId && { ignoreId }) })[0]?.starts ?? [];

describe("horários livres de um dia", () => {
  it("vão de 30 em 30 minutos dentro do expediente, sem invadir o almoço", () => {
    expect(mondayStarts(agenda())).toEqual([
      480, 510, 540, 570, 600, 630, 660, 810, 840, 870, 900, 930, 960, 990, 1020,
    ]);
  });

  it("saem os que encostariam numa consulta marcada", () => {
    expect(mondayStarts(agenda({ appointments: [booked(MONDAY, at(9), at(10))] })).slice(0, 2)).toEqual([480, 600]);
  });

  it("incluem o fim de uma consulta que termina fora da grade", () => {
    const current = agenda({ appointments: [booked(MONDAY, at(8), at(8, 45))] });
    expect(mondayStarts(current, 45).slice(0, 3)).toEqual([525, 540, 570]);
  });

  it("guardam a folga antes e depois de cada consulta", () => {
    const current = agenda({ rules: { bufferMinutes: 15 }, appointments: [booked(MONDAY, at(9, 30), at(10, 30))] });
    expect(mondayStarts(current).slice(0, 3)).toEqual([480, 645, 660]);
    expect(mondayStarts(current, 90)).not.toContain(480);
  });

  it("não perdem hora por consulta cancelada, mas perdem por falta e por atendida", () => {
    const current = (status: "cancelled" | "no_show" | "completed") =>
      mondayStarts(agenda({ appointments: [booked(MONDAY, at(9), at(10), { status })] }));
    expect(current("cancelled")).toContain(at(9));
    expect(current("no_show")).not.toContain(at(9));
    expect(current("completed")).not.toContain(at(9));
  });

  it("respeitam bloqueio de vários dias só na faixa bloqueada", () => {
    const blocks = [block("2027-03-10", { toDay: "2027-03-20", start: at(8), end: at(16, 40) })];
    expect(mondayStarts(agenda({ blocks }), 30)).toEqual([at(17), at(17, 30)]);
  });

  it("somem no feriado, a não ser que o consultório atenda em feriado", () => {
    const blocks = [holiday(MONDAY)];
    expect(mondayStarts(agenda({ blocks }))).toEqual([]);
    expect(mondayStarts(agenda({ blocks, rules: { closesOnHolidays: false } }))).toHaveLength(15);
  });

  it("não existem em dia sem expediente nem quando a consulta não cabe no período", () => {
    expect(staffDays(agenda(), { now, duration: 30, from: "2027-03-13", days: 2 })).toEqual([]);
    expect(mondayStarts(agenda(), 300)).toEqual([]);
  });

  it("ao remarcar, a consulta não cruza consigo mesma", () => {
    const current = agenda({ appointments: [booked(MONDAY, at(8), at(9), { id: "a" })] });
    expect(mondayStarts(current, 60, "a")).toContain(at(8, 30));
    expect(mondayStarts(current)).not.toContain(at(8, 30));
  });
});

describe("o que o paciente pode marcar", () => {
  const first = (time: string) => patientDays(agenda(), { now: time, duration: 60 })[0];

  it("começa exatamente 24 h depois de agora", () => {
    expect(first(moment("2027-03-14", at(9)))).toEqual({ day: MONDAY, starts: expect.arrayContaining([at(9)]) });
    expect(first(moment("2027-03-14", at(9)))?.starts[0]).toBe(at(9));
    expect(first(moment("2027-03-14", at(9, 1)))?.starts[0]).toBe(at(9, 30));
    expect(first("2027-03-14T12:00:00.001Z")?.starts[0]).toBe(at(9, 30));
  });

  it("vai até o último dia da janela, com ele incluído", () => {
    const days = (horizonDays: number) =>
      patientDays(agenda({ rules: { horizonDays } }), { now, duration: 60 }).map(({ day }) => day);
    expect(days(3)).toEqual([MONDAY]);
    expect(days(2)).toEqual([]);
  });

  it("atravessa a virada do ano pulando o Natal, o ano novo e o fim de semana", () => {
    let id = 0;
    const blocks = [2026, 2027].flatMap(nationalHolidays).map((item) => ({ ...item, id: String(id++) }));
    const days = patientDays(agenda({ blocks, rules: { horizonDays: 13 } }), {
      now: moment("2026-12-23", at(12)),
      duration: 60,
    });
    expect(days.map(({ day }) => day)).toEqual([
      "2026-12-24",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-04",
      "2027-01-05",
    ]);
  });

  it("oferece 29 de fevereiro quando ele existe", () => {
    const days = (year: number) =>
      patientDays(agenda({ rules: { horizonDays: 4 } }), { now: moment(`${year}-02-27`, at(8)), duration: 60 });
    expect(days(2028).map(({ day }) => day)).toContain("2028-02-29");
    expect(days(2027).map(({ day }) => day)).toEqual(["2027-03-01", "2027-03-02", "2027-03-03"]);
  });

  it("aceita só hora que foi oferecida", () => {
    const current = agenda({ appointments: [booked(MONDAY, at(9), at(10), { id: "a" })] });
    const search = { now, duration: 60 };
    const allows = (day: string, start: number, ignoreId?: string) =>
      isOpenToPatient(current, { day, start }, { ...search, ...(ignoreId && { ignoreId }) });
    expect(allows(MONDAY, at(8))).toBe(true);
    expect(allows(MONDAY, at(9))).toBe(false);
    expect(allows(MONDAY, at(9), "a")).toBe(true);
    expect(allows(MONDAY, at(8, 10))).toBe(false);
    expect(allows("2027-03-12", at(14))).toBe(false);
    expect(allows("2027-03-14", at(10))).toBe(false);
    expect(allows("2027-06-14", at(10))).toBe(false);
  });
});

describe("o que o painel pode marcar", () => {
  it("ignora antecedência e janela aberta, mas não oferece hora que já começou", () => {
    const today = staffDays(agenda(), { now: moment(MONDAY, at(9)), duration: 30, from: MONDAY, days: 1 });
    expect(today[0]?.starts[0]).toBe(at(9, 30));
    const far = staffDays(agenda(), { now, duration: 30, from: "2028-03-13", days: 7 });
    expect(far.map(({ day }) => day)).toEqual(["2028-03-13", "2028-03-14", "2028-03-15", "2028-03-16", "2028-03-17"]);
  });

  it("não oferece dia que já passou", () => {
    expect(staffDays(agenda(), { now, duration: 30, from: "2027-03-08", days: 4 })).toEqual([]);
  });
});
