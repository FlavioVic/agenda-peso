import { describe, expect, test } from "vitest";
import { addDays, weekdayOf } from "@/domain/scheduling/time";
import { daysAround, firstFree, nearestStart, RETURNS, suggest } from "@/features/staff/visit/pick-slot";
import { at } from "../scheduling/sample";

/** Terça, 10h30. */
const like = { day: "2027-03-16", start: at(10, 30) };
const week = (after: number, starts: number[]) => {
  const { from, days } = daysAround(like.day, after);
  return Array.from({ length: days }, (_, index) => ({ day: addDays(from, index), starts }));
};

describe("a hora que já vem escolhida no retorno", () => {
  test.each(RETURNS)("em %i dias: o mesmo dia da semana, a mesma hora", (after) => {
    const slot = suggest(week(after, [at(9), at(10, 30), at(14)]), addDays(like.day, after), like);
    expect(slot?.start).toBe(like.start);
    expect(weekdayOf(slot!.day)).toBe(weekdayOf(like.day));
  });

  test("sem ela na terça, vale a mesma hora no dia mais perto do prazo", () => {
    const target = addDays(like.day, 30);
    const days = week(30, [at(10, 30)]).map((option) =>
      weekdayOf(option.day) === weekdayOf(like.day) ? { ...option, starts: [at(16)] } : option,
    );
    expect(suggest(days, target, like)).toEqual({ day: target, start: at(10, 30) });
  });

  test("sem ela em dia nenhum, vale a mais próxima; sem vaga, nada", () => {
    expect(suggest(week(15, [at(8), at(11)]), addDays(like.day, 15), like)?.start).toBe(at(11));
    expect(suggest(week(15, []), addDays(like.day, 15), like)).toBeNull();
  });
});

test("remarcar abre no primeiro dia com vaga, na hora mais perto da que era", () => {
  const days = [
    { day: "2027-03-16", starts: [] },
    { day: "2027-03-17", starts: [at(8), at(12)] },
  ];
  expect(firstFree(days, at(11))).toEqual({ day: "2027-03-17", start: at(12) });
  expect(firstFree([], at(11))).toBeNull();
  expect(nearestStart([], at(9))).toBeNull();
});
