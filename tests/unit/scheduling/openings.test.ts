import { describe, expect, it } from "vitest";
import { lastOpening, openingOn } from "@/domain/scheduling/openings";
import { addMinutes, slotAt } from "@/domain/scheduling/time";
import { agenda, at, block, holiday, MONDAY, moment } from "./sample";

const FRIDAY = "2027-03-12";

/** Prazo do paciente mais 12 h (D75). */
const reminder = (current: ReturnType<typeof agenda>, day: string, start: number) =>
  lastOpening(current, slotAt(addMinutes(moment(day, start), -(current.rules.changeNoticeMinutes + 720))));

describe("a que horas o consultório abre", () => {
  it("é o começo do primeiro período", () => expect(openingOn(agenda(), MONDAY)).toBe(at(8)));

  it("com a manhã bloqueada, é a primeira hora que sobra", () => {
    const morning = (end: number) => agenda({ blocks: [block(MONDAY, { start: at(7), end })] });
    expect(openingOn(morning(at(9, 20)), MONDAY)).toBe(at(9, 20));
    expect(openingOn(morning(at(12)), MONDAY)).toBe(at(13, 30));
  });

  it("não abre em fim de semana, feriado nem dia bloqueado em pedaços", () => {
    expect(openingOn(agenda(), "2027-03-14")).toBeNull();
    expect(openingOn(agenda({ blocks: [holiday(MONDAY)] }), MONDAY)).toBeNull();
    const pieces = [block(MONDAY, { start: at(12), end: at(20) }), block(MONDAY, { start: at(6), end: at(12) })];
    expect(openingOn(agenda({ blocks: pieces }), MONDAY)).toBeNull();
  });
});

describe("a última vez que o consultório abriu", () => {
  it("conta com o minuto em que abre, e um minuto antes ainda é a sexta", () => {
    expect(lastOpening(agenda(), { day: MONDAY, start: at(8) })).toEqual({ day: MONDAY, start: at(8) });
    expect(lastOpening(agenda(), { day: MONDAY, start: at(7, 59) })).toEqual({ day: FRIDAY, start: at(8) });
  });

  it("pula feriado e férias, inclusive na virada do ano", () => {
    const blocks = [holiday("2026-12-25"), holiday("2027-01-01"), block("2026-12-21", { toDay: "2026-12-31" })];
    expect(lastOpening(agenda({ blocks }), { day: "2027-01-03", start: at(12) })?.day).toBe("2026-12-18");
  });

  it("não existe para quem não atende em dia nenhum", () => {
    const closed = agenda({ rules: { weekHours: [[], [], [], [], [], [], []] } });
    expect(lastOpening(closed, { day: MONDAY, start: at(12) })).toBeNull();
  });
});

describe("quando o lembrete vence", () => {
  it.each([
    ["segunda às 9h vence na sexta", MONDAY, at(9), FRIDAY],
    ["terça às 9h também vence na sexta, porque segunda às 8h só está a 25 h", "2027-03-16", at(9), FRIDAY],
    ["quarta às 9h vence na segunda", "2027-03-17", at(9), MONDAY],
    ["terça às 20h, exatamente 36 h depois da abertura, ainda vence na segunda", "2027-03-16", at(20), MONDAY],
    ["um minuto antes disso já vence na sexta", "2027-03-16", at(19, 59), FRIDAY],
  ])("%s", (_, day, start, expected) =>
    expect(reminder(agenda(), day, start)).toEqual({ day: expected, start: at(8) }),
  );

  it("em semana com feriado, pula o feriado", () => {
    const blocks = [holiday("2027-03-26")];
    expect(reminder(agenda({ blocks }), "2027-03-29", at(10))).toEqual({ day: "2027-03-25", start: at(8) });
    expect(reminder(agenda({ blocks, rules: { closesOnHolidays: false } }), "2027-03-29", at(10))?.day).toBe(
      "2027-03-26",
    );
  });

  it("com prazo de 48 h, anda junto", () => {
    const current = agenda({ rules: { changeNoticeMinutes: 2880 } });
    expect(reminder(current, "2027-03-17", at(9))?.day).toBe(FRIDAY);
    expect(reminder(current, "2027-03-18", at(9))?.day).toBe(MONDAY);
  });

  it("nunca cai em dia fechado nem depois do prazo, em um ano inteiro de consultas", () => {
    const current = agenda({
      blocks: [holiday("2027-03-26"), holiday("2027-04-21"), block("2027-07-05", { toDay: "2027-07-23" })],
    });
    for (let hour = 0; hour < 24 * 365; hour += 5) {
      const visit = slotAt(addMinutes(moment("2027-01-10", 0), hour * 60));
      const due = reminder(current, visit.day, visit.start);
      expect(due && openingOn(current, due.day)).toBe(due?.start);
      expect(moment(due!.day, due!.start) <= addMinutes(moment(visit.day, visit.start), -2160)).toBe(true);
    }
  });
});
