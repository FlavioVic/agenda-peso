import { describe, expect, it } from "vitest";
import { type AgendaEvent, planNotices } from "@/domain/notices/plan";
import { addDays, addMinutes, slotAt, weekdayOf } from "@/domain/scheduling/time";
import { at, block, holiday, LAST_FRIDAY, moment, MONDAY, rules, TUESDAY, WEDNESDAY } from "./sample";

const THURSDAY_BEFORE = "2027-03-04";

function plan(change: Partial<AgendaEvent> = {}) {
  const event: AgendaEvent = {
    fact: "booked",
    by: "patient",
    slot: { day: MONDAY, start: at(10) },
    now: moment(THURSDAY_BEFORE, 10),
    rules,
    blocks: [],
    ...change,
  };
  return Object.fromEntries(planNotices(event).map(({ kind, dueAt }) => [kind, dueAt]));
}

describe("marcou", () => {
  it("com 10 dias: confirma já e lembra na sexta, quando a consulta é na segunda", () => {
    expect(plan()).toEqual({ booked: moment(THURSDAY_BEFORE, 10), reminder: moment(LAST_FRIDAY, 8) });
  });

  it.each([
    ["30 h", moment(TUESDAY, 10), { day: WEDNESDAY, start: at(16) }],
    ["3 h", moment(TUESDAY, 10), { day: TUESDAY, start: at(13) }],
  ])("com %s: só confirma", (_, now, slot) => {
    expect(plan({ now, slot, by: "professional" })).toEqual({ booked: now });
  });

  it.each([
    ["terça cedo ainda é na sexta: segunda só teria 25 h", { day: TUESDAY, start: at(9) }, LAST_FRIDAY],
    ["quarta cedo é na segunda", { day: WEDNESDAY, start: at(9) }, MONDAY],
    ["terça às 20h é na segunda, com 36 h exatas", { day: TUESDAY, start: at(20) }, MONDAY],
    ["terça às 19h59 é na sexta, por um minuto", { day: TUESDAY, start: at(19, 59) }, LAST_FRIDAY],
  ])("lembrete da consulta de %s", (_, slot, day) => expect(plan({ slot }).reminder).toBe(moment(day, 8)));

  it("depois de feriado: a Sexta-feira Santa não conta como dia de atendimento", () => {
    const slot = { day: "2027-03-29", start: at(10) };
    expect(plan({ slot, blocks: [holiday("2027-03-26")] }).reminder).toBe(moment("2027-03-25", 8));
    const works = { ...rules, closesOnHolidays: false };
    expect(plan({ slot, blocks: [holiday("2027-03-26")], rules: works }).reminder).toBe(moment("2027-03-26", 8));
  });

  it("férias do consultório: volta até o último dia aberto, mesmo semanas antes", () => {
    const blocks = [block("2027-03-08", { toDay: "2027-04-02" })];
    expect(plan({ slot: { day: "2027-04-05", start: at(10) }, blocks }).reminder).toBe(moment("2027-03-05", 8));
  });

  it("bloqueio só de manhã: lembra quando o consultório abre de fato", () => {
    const blocks = [block(LAST_FRIDAY, { start: at(7), end: at(12) })];
    expect(plan({ blocks }).reminder).toBe(moment(LAST_FRIDAY, 13, 30));
  });

  it("com prazo do paciente em 48 h, o lembrete anda junto", () => {
    const slot = { day: WEDNESDAY, start: at(9) };
    expect(plan({ slot }).reminder).toBe(moment(MONDAY, 8));
    expect(plan({ slot, rules: { ...rules, changeNoticeMinutes: at(48) } }).reminder).toBe(moment(LAST_FRIDAY, 8));
  });

  it("depois do momento do lembrete não nasce lembrete", () => {
    expect(plan({ now: moment(LAST_FRIDAY, 8, 1) })).toEqual({ booked: moment(LAST_FRIDAY, 8, 1) });
  });

  it("nunca põe confirmação e lembrete no mesmo dia", () => {
    expect(plan({ now: moment(LAST_FRIDAY, 7) })).toEqual({ booked: moment(LAST_FRIDAY, 8) });
    expect(plan({ now: moment("2027-03-11", 22) })).toEqual({ booked: moment(LAST_FRIDAY, 8) });
    expect(plan({ now: moment("2027-03-11", 19, 59) }).reminder).toBe(moment(LAST_FRIDAY, 8));
  });

  it("consultório sem nenhum dia aberto antes da consulta: só confirma", () => {
    expect(plan({ rules: { ...rules, weekHours: Array.from({ length: 7 }, () => []) } })).toEqual({
      booked: moment(THURSDAY_BEFORE, 10),
    });
  });
});

describe("entre 20h e 8h o vencimento passa para as 8h", () => {
  it.each([
    [19, 59, 0, 19, 59],
    [20, 0, 1, 8, 0],
    [23, 30, 1, 8, 0],
    [0, 0, 0, 8, 0],
    [7, 59, 0, 8, 0],
    [8, 0, 0, 8, 0],
  ])("marcou às %i:%i", (hour, minute, days, dueHour, dueMinute) => {
    expect(plan({ now: moment(THURSDAY_BEFORE, hour, minute) }).booked).toBe(
      moment(addDays(THURSDAY_BEFORE, days), dueHour, dueMinute),
    );
  });

  it.each([
    ["abre às 6h", at(6)],
    ["só abre à noite, às 20h30", at(20, 30)],
  ])("o lembrete de quem %s vence às 8h do mesmo dia, que é dia de atendimento", (_, start) => {
    const weekHours = rules.weekHours.map((periods) => (periods.length ? [{ start, end: start + 120 }] : []));
    expect(plan({ rules: { ...rules, weekHours } }).reminder).toBe(moment(LAST_FRIDAY, 8));
  });
});

describe("o que muda depois de marcada", () => {
  const now = moment(LAST_FRIDAY, 15);

  it("remarcou para mais cedo: avisa já e refaz o lembrete pela hora nova", () => {
    const earlier = { day: WEDNESDAY, start: at(9) };
    const before = { day: "2027-03-24", start: at(9) };
    expect(plan({ fact: "rescheduled", before, slot: earlier, now })).toEqual({
      rescheduled: now,
      reminder: moment(MONDAY, 8),
    });
    expect(plan({ fact: "rescheduled", before, slot: { day: MONDAY, start: at(9) }, now })).toEqual({
      rescheduled: now,
    });
  });

  it("cancelou: avisa já e mais nada", () => expect(plan({ fact: "cancelled", now })).toEqual({ cancelled: now }));
  it("faltou: propõe outra hora", () => {
    const after = moment(MONDAY, 11, 5);
    expect(plan({ fact: "no_show", by: "professional", now: after })).toEqual({ missed: after });
  });
  it("atendida ou desfeita: nenhum aviso", () => {
    expect(plan({ fact: "completed", by: "professional", now: moment(MONDAY, 12) })).toEqual({});
    expect(plan({ fact: "reopened", by: "professional", now: moment(MONDAY, 12) })).toEqual({});
  });
});

describe("e-mail ao nutricionista", () => {
  const now = moment(TUESDAY, 22);
  const tomorrow = { day: WEDNESDAY, start: at(23) };
  const later = { day: "2027-03-18", start: at(9) };

  it.each(["booked", "rescheduled", "cancelled"] as const)(
    "%s pelo paciente para amanhã: na hora, até de noite",
    (fact) => {
      expect(plan({ fact, now, slot: tomorrow, before: tomorrow }).near_change).toBe(now);
    },
  );

  it("vale também quando a consulta sai de hoje ou de amanhã", () => {
    expect(plan({ fact: "rescheduled", now, before: tomorrow, slot: later }).near_change).toBe(now);
    expect(plan({ fact: "rescheduled", now, before: later, slot: tomorrow }).near_change).toBe(now);
  });

  it("depois de amanhã, nenhum e-mail", () => {
    for (const fact of ["booked", "rescheduled", "cancelled"] as const)
      expect(plan({ fact, now, slot: later, before: later })).not.toHaveProperty("near_change");
  });

  it("o que o próprio nutricionista faz não vira e-mail para ele", () => {
    for (const fact of ["booked", "rescheduled", "cancelled"] as const)
      expect(plan({ fact, now, slot: tomorrow, before: tomorrow, by: "professional" })).not.toHaveProperty(
        "near_change",
      );
  });
});

it("em qualquer hora de qualquer dia, o lembrete vence em dia aberto, de dia, e 12 h antes do prazo do paciente", () => {
  const blocks = [holiday("2027-03-26"), holiday("2027-04-21"), block("2027-04-06", { toDay: "2027-04-07" })];
  const closed = new Set(["2027-03-26", "2027-04-21", "2027-04-06", "2027-04-07"]);
  let reminders = 0;
  for (let offset = 0; offset < 60; offset++) {
    for (const start of [at(8), at(11), at(13, 30), at(17)]) {
      for (const deadline of [at(12), at(24), at(48)]) {
        const slot = { day: addDays(MONDAY, offset), start };
        const { reminder } = plan({ slot, blocks, rules: { ...rules, changeNoticeMinutes: deadline } });
        if (!reminder) continue;
        reminders++;
        const due = slotAt(reminder);
        expect(rules.weekHours[weekdayOf(due.day)]).not.toHaveLength(0);
        expect(closed.has(due.day)).toBe(false);
        expect(due.start).toBeGreaterThanOrEqual(at(8));
        expect(due.start).toBeLessThan(at(20));
        expect(reminder <= addMinutes(moment(slot.day, 0, start), -deadline - at(12))).toBe(true);
      }
    }
  }
  expect(reminders).toBe(720);
});
