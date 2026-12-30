import { describe, expect, test } from "vitest";
import type { DayAgenda, StaffAppointment } from "@/application/contracts";
import { planDay } from "@/features/staff/today/day-lines";
import { at } from "../scheduling/sample";

const DAY = "2027-03-15";
const visit = (start: number, end: number): StaffAppointment => ({
  id: String(start),
  patient: { id: "p", name: "Lia", phone: "11900000001" },
  kind: "return",
  mode: "in_person",
  day: DAY,
  start,
  end,
  status: "confirmed",
  intake: "not_started",
  meetingUrl: null,
  saidComing: false,
});
const agenda = (part: Partial<DayAgenda>): DayAgenda => ({
  day: DAY,
  hours: [
    { start: at(8), end: at(12) },
    { start: at(13), end: at(18) },
  ],
  items: [],
  blocks: [],
  ...part,
});
const block = (start: number, end: number) => ({
  id: "b",
  fromDay: DAY,
  toDay: DAY,
  start,
  end,
  reason: "Congresso",
  source: "manual" as const,
});
const shape = (part: Partial<DayAgenda>, now: number | null) =>
  planDay(agenda(part), now).lines.map(({ type, start, end }) => [type, start / 60, end / 60]);

describe("o dia em linhas", () => {
  test("consultas, folgas e almoço na ordem do relógio", () => {
    expect(shape({ items: [visit(at(9), at(10)), visit(at(13), at(14))] }, at(7))).toEqual([
      ["free", 8, 9],
      ["visit", 9, 10],
      ["free", 10, 12],
      ["visit", 13, 14],
      ["free", 14, 18],
    ]);
  });

  test("o intervalo entre duas consultas não é hora livre", () => {
    const items = [visit(at(8), at(9)), visit(at(9, 10), at(12)), visit(at(13), at(18))];
    expect(shape({ items }, at(7)).map(([type]) => type)).toEqual(["visit", "visit", "visit"]);
  });

  test("a folga que passou sai, e a consulta que passou fica", () => {
    expect(shape({ items: [visit(at(9), at(10))] }, at(12, 30))).toEqual([
      ["visit", 9, 10],
      ["free", 13, 18],
    ]);
  });

  test("bloqueio de dia inteiro mostra só o expediente; fora dele, nada", () => {
    expect(shape({ blocks: [block(0, 1440)] }, null)).toEqual([["block", 8, 18]]);
    expect(shape({ hours: [], blocks: [block(0, 1440)] }, null)).toEqual([]);
  });
});

describe("o fio de agora", () => {
  const items = [visit(at(9), at(10))];
  const mark = (now: number, blocks: DayAgenda["blocks"] = []) => planDay(agenda({ items, blocks }), now).now;

  test("anda por dentro da linha que está acontecendo", () => {
    expect(mark(at(8))).toEqual({ index: 0, progress: 0 });
    expect(mark(at(9, 45))).toEqual({ index: 0, progress: 0.75 });
    expect(mark(at(10))).toEqual({ index: 1, progress: 0 });
  });

  test("antes de abrir, no almoço e no fim, fica entre as linhas", () => {
    expect(mark(at(7))).toEqual({ index: 0, progress: null });
    expect(mark(at(12, 30))).toEqual({ index: 1, progress: null });
    expect(mark(at(19))).toEqual({ index: 1, progress: null });
  });

  test("encaixe em cima de bloqueio: o fio é de quem está sendo atendido", () => {
    const { lines, now } = planDay(agenda({ items, blocks: [block(at(8), at(12))] }), at(9, 30));
    expect(lines[now!.index]?.type).toBe("visit");
  });

  test("outro dia não tem fio", () => expect(planDay(agenda({ items }), null).now).toBeNull());
});
