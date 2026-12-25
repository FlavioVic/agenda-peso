import { describe, expect, test } from "vitest";
import { type Coming, mainActionOf, momentOf, stageFor } from "@/features/appointment/moment";
import { appointment, online } from "./sample";

const coming = (now: string, visit = appointment) => {
  const moment = momentOf(visit, now);
  if (moment.name !== "coming") throw new Error(`Já é ${moment.name}.`);
  return moment;
};

describe("em que pé está", () => {
  test("os dias viram à meia-noite de São Paulo, e não a cada 24 horas", () => {
    expect(coming("2026-12-29T02:59:00.000Z").days).toBe(2);
    expect(coming("2026-12-29T03:00:00.000Z").days).toBe(1);
    expect(coming("2026-12-30T03:00:00.000Z").days).toBe(0);
  });

  test("dá para mudar até o minuto do prazo, com ele incluído", () => {
    expect(coming("2026-12-29T14:00:00.000Z").canChange).toBe(true);
    expect(coming("2026-12-29T14:01:00.000Z").canChange).toBe(false);
  });

  test("se o servidor já recusou, o relógio do aparelho não devolve", () => {
    expect(coming("2026-12-20T14:00:00.000Z", { ...appointment, canChange: false }).canChange).toBe(false);
  });

  test("o prazo só é dito nos dois últimos dias dele", () => {
    expect(coming("2026-12-20T14:00:00.000Z").limit).toBeNull();
    expect(coming("2026-12-28T14:00:00.000Z").limit).toEqual({ day: "2026-12-29", start: 660 });
    expect(coming("2026-12-29T14:01:00.000Z").limit).toBeNull();
  });

  test("na hora de começar as respostas fecham, e na de terminar a consulta passou", () => {
    expect(coming("2026-12-30T13:59:00.000Z")).toMatchObject({ minutes: 1, hasStarted: false, intake: "not_started" });
    expect(coming("2026-12-30T14:00:00.000Z")).toMatchObject({ minutes: 0, hasStarted: true, intake: "closed" });
    expect(coming("2026-12-30T14:59:00.000Z").hasStarted).toBe(true);
    expect(momentOf(appointment, "2026-12-30T15:00:00.000Z")).toEqual({ name: "past" });
  });

  test("a chamada abre 15 minutos antes, e só no on-line", () => {
    expect(coming("2026-12-30T13:44:00.000Z", online).isCallOpen).toBe(false);
    expect(coming("2026-12-30T13:45:00.000Z", online).isCallOpen).toBe(true);
    expect(coming("2026-12-30T13:45:00.000Z").isCallOpen).toBe(false);
  });

  test("cancelada continua cancelada depois da hora, e diz por quem", () => {
    const now = "2027-01-02T14:00:00.000Z";
    expect(momentOf({ ...appointment, status: "cancelled" }, now).name).toBe("cancelled");
    const byPractice = { ...appointment, status: "cancelled", cancelledByPractice: true } as const;
    expect(momentOf(byPractice, now).name).toBe("cancelled_by_practice");
  });
});

describe("a ação principal", () => {
  const moment = (part: Partial<Coming> = {}): Coming => ({ ...coming("2026-12-20T14:00:00.000Z"), ...part });

  test.each([
    ["not_started", "start"],
    ["draft", "resume"],
    ["sent", "review"],
    ["closed", "talk"],
  ] as const)("primeira consulta com respostas em %s: %s", (intake, action) => {
    expect(mainActionOf(appointment, moment({ intake }))).toBe(action);
  });

  test.each(["not_started", "draft", "sent"] as const)("em retorno, responder nunca vem primeiro (%s)", (intake) => {
    expect(mainActionOf({ ...appointment, kind: "return" }, moment({ intake }))).toBe("calendar");
  });

  test("com a chamada aberta, entrar; sem o endereço dela, falar com o consultório", () => {
    expect(mainActionOf(online, moment({ isCallOpen: true }))).toBe("join");
    expect(mainActionOf({ ...online, meetingUrl: null }, moment({ isCallOpen: true }))).toBe("talk");
  });

  test("em andamento, chegar: o mapa ou, sem endereço, a conversa", () => {
    expect(mainActionOf(appointment, moment({ hasStarted: true }))).toBe("map");
    expect(mainActionOf({ ...appointment, place: null }, moment({ hasStarted: true }))).toBe("talk");
  });
});

test("a luz é a da hora marcada, e a de quem perdeu ou veio é a do fim do dia", () => {
  expect(stageFor(appointment, { name: "cancelled" })).toEqual({ scene: "booking", minutes: 660 });
  expect(stageFor(appointment, coming("2026-12-20T14:00:00.000Z"))).toEqual({ scene: "booked", minutes: 660 });
  expect(stageFor(appointment, { name: "past" })).toEqual({ scene: "booking", minutes: 1080 });
});
