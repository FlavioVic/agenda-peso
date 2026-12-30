import { describe, expect, it } from "vitest";
import { readyToSend, type WaitingNotice } from "@/domain/notices/automatic";
import { MAX_ATTEMPTS } from "@/domain/notices/retry";
import { waitsForPerson } from "@/domain/notices/queue";
import { instantOf } from "@/domain/scheduling/time";

const TODAY = "2027-03-10";
const at = (hour: number, day = TODAY) => instantOf({ day, start: hour * 60 });
const visit = { id: "a", day: "2027-03-15", start: 600, end: 660, status: "confirmed" } as WaitingNotice["appointment"];
const notice = (change: Partial<WaitingNotice> = {}): WaitingNotice => ({
  kind: "reminder",
  dueAt: at(15),
  status: "pending",
  attempts: 0,
  appointment: visit,
  ...change,
});
const kindsAt = (now: string, ...notices: WaitingNotice[]) => readyToSend(notices, now).map(({ kind }) => kind);

describe("o que pode sair sozinho agora", () => {
  it("o que vence hoje vai já de manhã: na hospedagem gratuita o despertador toca uma vez por dia", () => {
    expect(kindsAt(at(9), notice())).toEqual(["reminder"]);
    expect(kindsAt(at(9), notice({ dueAt: at(9, "2027-03-11") }))).toEqual([]);
  });

  it("das 8h às 20h", () => {
    expect([7, 8, 19, 20].map((hour) => kindsAt(at(hour), notice()).length)).toEqual([0, 1, 1, 0]);
  });

  it("não manda o que alguém já abriu no WhatsApp, nem insiste para sempre", () => {
    expect(kindsAt(at(9), notice({ status: "prepared" }))).toEqual([]);
    expect(kindsAt(at(9), notice({ attempts: MAX_ATTEMPTS, dueAt: at(8) }))).toEqual([]);
  });

  it("o que já falhou espera a hora da nova tentativa", () => {
    expect(kindsAt(at(9), notice({ attempts: 1, dueAt: at(10) }))).toEqual([]);
    expect(kindsAt(at(10), notice({ attempts: 1, dueAt: at(10) }))).toEqual(["reminder"]);
  });

  it("falta só vira mensagem no dia seguinte, porque pode ter sido engano", () => {
    const missed = notice({
      kind: "missed",
      dueAt: at(11),
      appointment: { ...visit, day: TODAY, status: "no_show" },
    });
    expect(kindsAt(at(12), missed)).toEqual([]);
    expect(kindsAt(at(9, "2027-03-11"), missed)).toEqual(["missed"]);
  });

  it("uma mensagem por consulta", () => {
    expect(kindsAt(at(9), notice({ kind: "booked" }), notice({ kind: "rescheduled" }), notice())).toEqual(["reminder"]);
  });
});

it("com o envio automático, só espera por uma pessoa o que parou", () => {
  const due = { urgency: "today", status: "pending", isStuck: false } as const;
  expect(waitsForPerson(due, false)).toBe(true);
  expect(waitsForPerson(due, true)).toBe(false);
  expect(waitsForPerson({ ...due, isStuck: true }, true)).toBe(true);
  expect(waitsForPerson({ ...due, status: "prepared" }, true)).toBe(true);
  expect(waitsForPerson({ ...due, isStuck: true, urgency: "later" }, true)).toBe(false);
});
