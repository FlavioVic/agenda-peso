import { describe, expect, it } from "vitest";
import { ok } from "@/domain/result";
import { checkBlock, checkRules, isPeriod } from "@/domain/scheduling/rules";
import type { AgendaRules } from "@/domain/scheduling/types";
import { at, MONDAY, rules } from "./sample";

const problem = (change: Partial<AgendaRules>) => {
  const result = checkRules({ ...rules, ...change });
  return result.ok ? null : result.fieldId;
};
const monday = (...periods: [number, number][]) => ({
  weekHours: rules.weekHours.map((day, index) => (index === 1 ? periods.map(([start, end]) => ({ start, end })) : day)),
});

describe("regras da agenda", () => {
  it("aceita as de exemplo, um dia fechado e períodos que se encostam", () => {
    expect(checkRules(rules)).toEqual(ok(rules));
    expect(problem(monday())).toBeNull();
    expect(problem(monday([at(8), at(12)], [at(12), at(18)]))).toBeNull();
    expect(problem(monday([at(14), at(18)], [at(8), at(12)]))).toBeNull();
    expect(problem(monday([0, 1440]))).toBeNull();
  });

  it.each<[string, Partial<AgendaRules>, string]>([
    ["fim antes do começo", monday([at(8), at(12)], [at(14), at(13)]), "weekHours.1.1"],
    ["fim igual ao começo", monday([at(8), at(8)]), "weekHours.1.0"],
    ["depois da meia-noite", monday([at(20), 1441]), "weekHours.1.0"],
    ["períodos sobrepostos", monday([at(8), at(12)], [at(11), at(18)]), "weekHours.1.1"],
    ["sobrepostos e fora de ordem", monday([at(11), at(18)], [at(8), at(12)]), "weekHours.1.1"],
    ["semana sem sete dias", { weekHours: [] }, "weekHours"],
    ["intervalo negativo", { bufferMinutes: -5 }, "bufferMinutes"],
    ["intervalo quebrado", { bufferMinutes: 7.5 }, "bufferMinutes"],
    ["antecedência negativa", { noticeMinutes: -1 }, "noticeMinutes"],
    ["prazo negativo", { changeNoticeMinutes: -1 }, "changeNoticeMinutes"],
    ["janela de zero dia", { horizonDays: 0 }, "horizonDays"],
    ["janela de mais de um ano", { horizonDays: 367 }, "horizonDays"],
    ["número que não é número", { horizonDays: Number.NaN }, "horizonDays"],
    [
      "consulta de zero minuto",
      { kinds: { ...rules.kinds, return: { durationMinutes: 0, modes: ["online"] } } },
      "kinds.return.durationMinutes",
    ],
    [
      "consulta sem modalidade",
      { kinds: { ...rules.kinds, first: { durationMinutes: 60, modes: [] } } },
      "kinds.first.modes",
    ],
  ])("recusa %s no campo certo", (_, change, fieldId) => expect(problem(change)).toBe(fieldId));
});

describe("bloqueio", () => {
  const input = { fromDay: MONDAY, toDay: MONDAY, start: at(14), end: at(18) };

  it("aceita um período do dia, o dia inteiro e vários dias", () => {
    expect(checkBlock(input)).toBe(true);
    expect(checkBlock({ ...input, start: 0, end: 1440, toDay: "2027-03-20" })).toBe(true);
  });

  it.each([
    ["termina antes de começar", { end: at(13) }],
    ["volta no tempo", { toDay: "2027-03-14" }],
    ["dia que não existe", { toDay: "2027-04-31" }],
    ["hora quebrada", { start: 10.5 }],
  ])("recusa o que %s", (_, change) => expect(checkBlock({ ...input, ...change })).toBe(false));

  it("um período tem começo, fim e cabe no dia", () => {
    expect(isPeriod({ start: 0, end: 1 })).toBe(true);
    expect(isPeriod({ start: -1, end: 60 })).toBe(false);
    expect(isPeriod({ start: Number.NaN, end: 60 })).toBe(false);
  });
});
