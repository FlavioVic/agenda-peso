import { describe, expect, test } from "vitest";
import type { DayAgenda, StaffAppointment } from "@/application/contracts";
import { cellsOf, firstOpening, shapeOf, startIn } from "@/features/staff/agenda/week-shape";
import { checkFitIn } from "@/features/staff/agenda/sketch";

const HOURS = [
  { start: 480, end: 720 },
  { start: 780, end: 1080 },
];
/** De segunda, 11 de janeiro de 2027, a domingo. */
const week = (change: (day: string, index: number) => Partial<DayAgenda> = () => ({})): DayAgenda[] =>
  Array.from({ length: 7 }, (_, index) => {
    const day = `2027-01-${11 + index}`;
    return { day, hours: index < 5 ? HOURS : [], items: [], blocks: [], ...change(day, index) };
  });
const visit = (day: string, start: number, end: number, id = `${day} ${start}`): StaffAppointment => ({
  ...{ id, day, start, end, kind: "return", mode: "in_person", status: "confirmed", intake: "sent" },
  ...{ patient: { id: "p", name: "Hugo Meireles", phone: "11912345678" }, meetingUrl: null, saidComing: false },
});
const block = (day: string, start: number, end: number) => ({
  ...{ id: "b", fromDay: day, toDay: day, start, end, reason: "Curso", source: "manual" as const },
});
const durations = { first: 60, return: 30 };
const shape = (days: DayAgenda[]) => shapeOf({ days, durations });

describe("quais colunas e quais horas", () => {
  test("cinco colunas quando ele não atende no fim de semana", () => {
    expect(shape(week()).days).toHaveLength(5);
  });

  test("sábado entra quando há expediente ou alguém marcado", () => {
    const open = week((_, index) => (index === 5 ? { hours: [{ start: 480, end: 720 }] } : {}));
    const booked = week((day, index) => (index === 6 ? { items: [visit(day, 600, 630)] } : {}));
    expect(shape(open).days).toHaveLength(6);
    expect(shape(booked).days.map(({ day }) => day)).toContain("2027-01-17");
  });

  test("dia útil sem expediente continua na semana: sumir com ele confundiria a data", () => {
    expect(shape(week((_, index) => (index === 2 ? { hours: [] } : {}))).days).toHaveLength(5);
  });

  test("as horas esticam até a consulta de fora do expediente, e até a que ainda se escreve", () => {
    const days = week((day, index) => (index === 0 ? { items: [visit(day, 1210, 1240)] } : {}));
    expect(shape(days).range).toEqual({ start: 480, end: 1260 });
    expect(shapeOf({ days, durations }, { start: 390, end: 420 }).range.start).toBe(360);
  });

  test("semana sem expediente nenhum ainda tem altura", () => {
    expect(shape(week(() => ({ hours: [] }))).range).toEqual({ start: 480, end: 1080 });
  });
});

describe("o que há numa coluna", () => {
  const day = "2027-01-12";
  const range = { start: 480, end: 1080 };
  const cells = (change: Partial<DayAgenda>) => cellsOf({ day, hours: HOURS, items: [], blocks: [], ...change }, range);

  test("o almoço é vazio de fora do expediente", () => {
    expect(cells({}).map(({ type, start, end }) => [type, start, end])).toEqual([
      ["free", 480, 720],
      ["closed", 720, 780],
      ["free", 780, 1080],
    ]);
  });

  test("consulta dentro de bloqueio vem marcada e por cima dele", () => {
    const found = cells({ items: [visit(day, 780, 810)], blocks: [block(day, 780, 1080)] });
    const [under, over] = found.filter(({ start }) => start === 780);
    expect(under?.type).toBe("block");
    expect(over).toMatchObject({ type: "visit", isBlocked: true });
  });

  test("bloqueio do dia inteiro fica do tamanho da coluna", () => {
    expect(cells({ blocks: [block(day, 0, 1440)] })).toEqual([expect.objectContaining({ type: "block", ...range })]);
  });

  test("nenhuma consulta some, nem uma em cima da outra", () => {
    const items = [visit(day, 600, 660), visit(day, 630, 660), visit(day, 300, 330)];
    expect(cells({ items }).filter(({ type }) => type === "visit")).toHaveLength(3);
  });
});

describe("a hora que o toque escolhe", () => {
  test("meia hora tocada, sem passar por cima da consulta seguinte", () => {
    expect(startIn({ start: 600, end: 720 }, 645, 30)).toBe(630);
    expect(startIn({ start: 600, end: 720 }, 715, 60)).toBe(660);
    expect(startIn({ start: 610, end: 720 }, 612, 30)).toBe(610);
  });

  test("vão menor que a consulta começa no começo dele", () => {
    expect(startIn({ start: 600, end: 620 }, 615, 30)).toBe(600);
  });

  test("a primeira livre pula o que já passou, o que está ocupado e o bloqueio", () => {
    const days = week((day, index) =>
      index === 1 ? { items: [visit(day, 600, 720)], blocks: [block(day, 780, 1080)] } : {},
    );
    expect(firstOpening(days, { day: "2027-01-12", start: 575 }, 30)).toEqual({ day: "2027-01-13", start: 480 });
    expect(firstOpening(days, { day: "2027-01-16", start: 0 }, 30)).toBeNull();
  });
});

describe("encaixe", () => {
  const days = week((day, index) =>
    index === 1 ? { items: [visit(day, 600, 630)], blocks: [block(day, 900, 960)] } : {},
  );
  const check = (start: number, end = start + 30) => checkFitIn(days, "2027-01-12", { start, end }, 10);

  test.each([
    ["livre", 480, []],
    ["fora do expediente", 1200, ["hours"]],
    ["no almoço", 730, ["hours"]],
    ["no intervalo", 635, ["buffer"]],
    ["sobre bloqueio", 900, ["block"]],
  ])("%s: entra, e avisa só o que atravessa", (_, start, crosses) => {
    expect(check(start)).toEqual({ collides: false, crosses });
  });

  test("em cima de outra consulta, nunca", () => {
    expect(check(615).collides).toBe(true);
  });

  test("remarcar para perto da própria hora não esbarra nela mesma", () => {
    expect(checkFitIn(days, "2027-01-12", { start: 615, end: 645 }, 10, "2027-01-12 600").collides).toBe(false);
  });

  test("passar da meia-noite é recusado aqui, como no servidor", () => {
    expect(check(1425).collides).toBe(true);
  });
});
