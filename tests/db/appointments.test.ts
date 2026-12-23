import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { toInstant } from "@/domain/scheduling/time";
import { bookAppointment, cancelAppointment, type NewAppointment, rescheduleAppointment } from "@/server/appointments";
import { closeDatabase, db } from "@/server/db/client";
import { findAppointment, listAppointments, listBlocks } from "@/server/db/queries";
import { appointments, settings } from "@/server/db/schema";
import { offeredServices, rescheduleOptions } from "@/server/offers";
import { createBlock, removeBlock } from "@/server/schedule";
import { MONDAY, NOW, resetDatabase } from "./setup";

const request = (change: Partial<NewAppointment> = {}): NewAppointment => ({
  serviceId: "primeira",
  mode: "presencial",
  day: MONDAY,
  start: 480,
  patient: { name: "Ana Teste", phone: "11955550100", email: "ana@example.com" },
  ...change,
});

async function booked(change: Partial<NewAppointment> = {}) {
  const result = await bookAppointment(request(change), "patient", NOW);
  if (!result.ok) throw new Error(result.reason);
  return result.value;
}

beforeEach(resetDatabase);
afterAll(closeDatabase);

describe("marcar", () => {
  it("grava a consulta e some com o horário da lista", async () => {
    const { id } = await booked();
    expect(await findAppointment(db(), { id })).toMatchObject({ day: MONDAY, start: 480, end: 540, status: "confirmed", isNew: true });
    const { services } = await offeredServices("patient", { now: NOW });
    expect(services[0]!.available[MONDAY]![0]).toBe(540);
  });

  it("com 20 pedidos simultâneos para o mesmo horário, só um vence", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => bookAppointment(request(), "patient", NOW)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok && result.reason === "slot_taken")).toHaveLength(19);
  });

  it("respeita o intervalo entre consultas também em pedidos simultâneos", async () => {
    await db().update(settings).set({ bufferMinutes: 15 });
    const results = await Promise.all([480, 540].map((start) => bookAppointment(request({ start }), "patient", NOW)));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("o banco recusa sobreposição mesmo sem passar pelas regras", async () => {
    await booked();
    const row = {
      code: "DIRETO",
      serviceId: "retorno",
      mode: "presencial" as const,
      startsAt: toInstant(MONDAY, 510),
      endsAt: toInstant(MONDAY, 540),
      patientName: "Fora das regras",
      patientPhone: "11955550101",
    };
    await expect(db().insert(appointments).values(row)).rejects.toMatchObject({ cause: { constraint_name: "appointments_no_overlap" } });
    const next = { ...row, startsAt: toInstant(MONDAY, 540), endsAt: toInstant(MONDAY, 570) };
    await expect(db().insert(appointments).values(next)).resolves.toBeDefined();
  });

  it.each([
    ["fora do expediente", { start: 720 }],
    ["fora da grade", { start: 487 }],
    ["no passado", { day: "2027-03-11" }],
    ["além da janela aberta", { day: "2027-05-17" }],
    ["em dia inválido", { day: "2027-02-30" }],
    ["em feriado", { day: "2027-03-26" }],
  ])("recusa horário %s", async (_name, change) => {
    expect(await bookAppointment(request(change), "patient", NOW)).toEqual({ ok: false, reason: "slot_taken" });
  });

  it("não aceita avaliação de medidas online nem serviço inexistente", async () => {
    const invalid = { ok: false, reason: "invalid_service" };
    expect(await bookAppointment(request({ serviceId: "medidas", mode: "online" }), "patient", NOW)).toEqual(invalid);
    expect(await bookAppointment(request({ serviceId: "outra" }), "patient", NOW)).toEqual(invalid);
  });

  it("o nutricionista encaixa sem antecedência mínima; o paciente não", async () => {
    const soon = toInstant(MONDAY, 470);
    expect((await bookAppointment(request(), "patient", soon)).ok).toBe(false);
    expect((await bookAppointment(request(), "professional", soon)).ok).toBe(true);
  });
});

describe("remarcar e cancelar", () => {
  it("remarca para um horário que se sobrepõe ao antigo", async () => {
    const { id } = await booked();
    expect(await rescheduleAppointment(id, { day: MONDAY, start: 510 }, "patient", NOW)).toEqual({ ok: true, value: null });
    expect(await findAppointment(db(), { id })).toMatchObject({ start: 510, end: 570 });
  });

  it("não remarca por cima de outra consulta", async () => {
    const { id } = await booked();
    await booked({ start: 600 });
    expect(await rescheduleAppointment(id, { day: MONDAY, start: 570 }, "patient", NOW)).toEqual({ ok: false, reason: "slot_taken" });
    const options = await rescheduleOptions("patient", { id, start: 480, end: 540 }, NOW);
    expect(options[MONDAY]!.slice(0, 5)).toEqual([480, 510, 540, 660, 810]);
  });

  it("cancelar devolve o horário, e uma consulta cancelada não muda mais", async () => {
    const { id } = await booked();
    expect((await cancelAppointment(id, "patient", NOW)).ok).toBe(true);
    await booked();
    expect(await cancelAppointment(id, "patient", NOW)).toEqual({ ok: false, reason: "not_found" });
    expect(await rescheduleAppointment(id, { day: MONDAY, start: 600 }, "patient", NOW)).toEqual({ ok: false, reason: "not_found" });
  });

  it("depois do prazo, só o nutricionista altera; depois do início, ninguém", async () => {
    const { id } = await booked();
    const dayBefore = toInstant("2027-03-14", 481);
    expect(await cancelAppointment(id, "patient", dayBefore)).toEqual({ ok: false, reason: "too_late" });
    expect(await cancelAppointment(id, "professional", toInstant(MONDAY, 480))).toEqual({ ok: false, reason: "too_late" });
    expect((await cancelAppointment(id, "professional", dayBefore)).ok).toBe(true);
  });
});

describe("bloqueios", () => {
  it("avisam sobre as consultas do período, sem cancelar nenhuma", async () => {
    await booked();
    const block = { fromDay: MONDAY, toDay: MONDAY, start: 500, end: 700, reason: "Curso" };
    expect(await createBlock(block, false, NOW)).toHaveLength(1);
    expect(await listBlocks(db(), MONDAY, MONDAY)).toHaveLength(0);
    expect(await createBlock(block, true, NOW)).toHaveLength(0);
    expect(await listAppointments(db(), MONDAY, MONDAY)).toHaveLength(1);
    expect((await bookAppointment(request({ start: 660 }), "professional", NOW)).ok).toBe(false);
  });

  it("marcar e bloquear ao mesmo tempo nunca passa sem aviso", async () => {
    const block = { fromDay: MONDAY, toDay: MONDAY, start: 0, end: 1440, reason: "" };
    const [booking, inside] = await Promise.all([bookAppointment(request(), "patient", NOW), createBlock(block, false, NOW)]);
    // Ou a consulta entrou e o bloqueio avisou, ou o bloqueio entrou e a consulta foi recusada.
    expect(inside.length).toBe(booking.ok ? 1 : 0);
  });

  it("os feriados de um ano novo entram sozinhos, e um feriado removido não volta", async () => {
    const later = new Date("2028-03-01T12:00:00Z");
    const goodFriday = "2028-04-14";
    await offeredServices("patient", { now: later });
    const [holiday] = await listBlocks(db(), goodFriday, goodFriday);
    expect(holiday!.reason).toBe("Feriado: Sexta-feira Santa");
    await removeBlock(holiday!.id);
    const { services } = await offeredServices("patient", { now: later });
    expect(services[0]!.available[goodFriday]).toBeDefined();
  });

  it("o nutricionista alcança um dia distante quando o pede", async () => {
    const far = "2027-11-08";
    const usual = await offeredServices("professional", { now: NOW });
    const asked = await offeredServices("professional", { now: NOW, focusDay: far });
    expect(usual.services[0]!.available[far]).toBeUndefined();
    expect(asked.services[0]!.available[far]).toBeDefined();
  });
});

it("cada consulta tem um código próprio", async () => {
  const first = await booked();
  const second = await booked({ start: 540 });
  expect(first.code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/);
  expect(second.code).not.toBe(first.code);
  const rows = await db().select().from(appointments).where(eq(appointments.code, first.code));
  expect(rows).toHaveLength(1);
});
