import { describe, expect, it } from "vitest";
import { arrangeQueue, makesSense, type OpenNotice, urgencyOf } from "@/domain/notices/queue";
import { retryAt } from "@/domain/notices/retry";
import { PATIENT_NOTICE_KINDS, type PatientNoticeKind } from "@/domain/notices/types";
import { addDays, addMinutes } from "@/domain/scheduling/time";
import type { AppointmentStatus, Instant } from "@/domain/scheduling/types";
import { at, LAST_FRIDAY, moment, MONDAY, TUESDAY, WEDNESDAY } from "./sample";

const visit = (id: string, day: string, status: AppointmentStatus = "confirmed") => ({
  id,
  day,
  start: at(10),
  end: at(11),
  status,
});
const notice = (kind: PatientNoticeKind, dueAt: Instant, appointment = visit("a", WEDNESDAY)): OpenNotice => ({
  kind,
  dueAt,
  appointment,
});

describe("urgência", () => {
  const now = moment(TUESDAY, 7, 40);
  it.each([
    ["ontem à noite", moment(MONDAY, 19, 59), "overdue"],
    ["hoje, mais tarde", moment(TUESDAY, 8), "today"],
    ["hoje, já passou", moment(TUESDAY, 0), "today"],
    ["amanhã", moment(WEDNESDAY, 0), "later"],
  ])("%s", (_, dueAt, urgency) => expect(urgencyOf(dueAt, now)).toBe(urgency));
});

describe("cada mensagem só vale enquanto a consulta combina com ela", () => {
  const start = moment(MONDAY, 10);
  const end = moment(MONDAY, 11);
  const valid = (status: AppointmentStatus, now: Instant) =>
    PATIENT_NOTICE_KINDS.filter((kind) => makesSense(kind, visit("a", MONDAY, status), now));

  it("marcada: tudo o que fala da hora marcada", () => {
    expect(valid("confirmed", addMinutes(start, -1))).toEqual(["booked", "reminder", "rescheduled", "link"]);
  });
  it("começou: lembrete não; o link ainda, porque a chamada on-line mora nele", () => {
    expect(valid("confirmed", start)).toEqual(["booked", "rescheduled", "link", "agreed"]);
    expect(valid("confirmed", end)).toEqual(["agreed"]);
  });
  it("cancelada, até a hora em que terminaria", () => {
    expect(valid("cancelled", addMinutes(end, -1))).toEqual(["cancelled"]);
    expect(valid("cancelled", end)).toEqual([]);
  });
  it("faltou: uma semana, que é quanto o link ainda abre", () => {
    expect(valid("no_show", addMinutes(end, 7 * 1440 - 1))).toEqual(["missed"]);
    expect(valid("no_show", addMinutes(end, 7 * 1440))).toEqual([]);
  });
  it("atendida: só o que ficou combinado, por um mês", () => {
    expect(valid("completed", addMinutes(start, -1))).toEqual([]);
    expect(valid("completed", addMinutes(end, 30 * 1440 - 1))).toEqual(["agreed"]);
    expect(valid("completed", addMinutes(end, 30 * 1440))).toEqual([]);
  });
});

describe("fila de avisos", () => {
  const now = moment(LAST_FRIDAY, 9);
  const kinds = (notices: OpenNotice[], at = now) =>
    arrangeQueue(notices, at).map(({ kind, urgency, appointment }) => `${appointment.id} ${kind} ${urgency}`);

  it("atrasado, hoje, depois; em cada um, a consulta mais próxima primeiro", () => {
    const [far, near, next] = [visit("far", WEDNESDAY), visit("near", MONDAY), visit("next", TUESDAY)];
    const queue = [
      notice("reminder", moment(MONDAY, 8), far),
      notice("reminder", moment(LAST_FRIDAY, 8), next),
      notice("reminder", moment(LAST_FRIDAY, 8), near),
      notice("booked", moment("2027-03-10", 8), { ...far, id: "late" }),
    ];
    expect(kinds(queue)).toEqual([
      "late booked overdue",
      "near reminder today",
      "next reminder today",
      "far reminder later",
    ]);
  });

  it("o que o tempo venceu some sozinho", () => {
    const over = visit("over", "2027-03-11");
    expect(
      kinds([notice("booked", moment("2027-03-10", 8), over), notice("reminder", moment("2027-03-10", 8), over)]),
    ).toEqual([]);
  });

  it("uma mensagem por pessoa: o lembrete de hoje já diz o que a confirmação esquecida diria", () => {
    const forgotten = [
      notice("link", moment("2027-03-05", 9)),
      notice("booked", moment("2027-03-05", 9)),
      notice("reminder", moment(MONDAY, 8)),
    ];
    expect(kinds(forgotten)).toEqual(["a booked overdue", "a reminder later"]);
    expect(kinds(forgotten, moment(MONDAY, 7))).toEqual(["a reminder today"]);
  });

  it("remarcada e confirmação da mesma consulta: fica a mais nova", () => {
    expect(kinds([notice("booked", now), notice("rescheduled", now)])).toEqual(["a rescheduled today"]);
  });
});

it("espera cada vez mais entre as tentativas e desiste depois da quinta", () => {
  const now = moment(MONDAY, 9);
  const waits = [1, 2, 3, 4].map((attempts) => Date.parse(retryAt(attempts, now)!) - Date.parse(now));
  expect(waits).toEqual([...waits].sort((a, b) => a - b));
  expect(new Set(waits).size).toBe(4);
  expect(waits[0]).toBe(60_000);
  // O aviso é de hoje ou de amanhã: a última tentativa ainda precisa cair no mesmo dia.
  expect(retryAt(4, now)! < moment(addDays(MONDAY, 1), 0)).toBe(true);
  expect(retryAt(5, now)).toBeNull();
  expect(retryAt(9, now)).toBeNull();
});
