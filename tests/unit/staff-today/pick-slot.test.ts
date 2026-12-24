import { describe, expect, test } from "vitest";
import { addDays, weekdayOf } from "@/domain/scheduling/time";
import { daysAround, groupStarts, nearestStart, RETURNS, suggest } from "@/features/staff/visit/pick-slot";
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

test("a mesma hora vai na frente, e nenhuma se repete ou some", () => {
  const starts = [at(8), at(10, 30), at(12), at(18)];
  const groups = groupStarts(starts, at(10, 30));
  expect(groups).toEqual({ same: [at(10, 30)], morning: [at(8)], afternoon: [at(12)], evening: [at(18)] });
  expect(nearestStart([], at(9))).toBeNull();
});
