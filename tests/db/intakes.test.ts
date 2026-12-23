import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { EXAMPLE_ANSWERS } from "@/domain/intake/example";
import { bookAppointment, cancelAppointment } from "@/server/appointments";
import { closeDatabase, db } from "@/server/db/client";
import { findAppointment } from "@/server/db/queries";
import { intakes } from "@/server/db/schema";
import { CONSENT_VERSION, readIntake, submitIntake } from "@/server/intakes";
import { withinLimit } from "@/server/rate-limit";
import { MONDAY, NOW, resetDatabase } from "./setup";

let appointmentId: string;

beforeEach(async () => {
  await resetDatabase();
  const patient = { name: "Ana Teste", phone: "11955550100", email: null };
  const result = await bookAppointment({ serviceId: "primeira", mode: "online", day: MONDAY, start: 480, patient }, "patient", NOW);
  if (!result.ok) throw new Error(result.reason);
  appointmentId = result.value.id;
});
afterAll(closeDatabase);

const submit = (change = {}) => submitIntake(appointmentId, { answers: EXAMPLE_ANSWERS, consent: true, ...change }, NOW);

describe("anamnese", () => {
  it("vai cifrada para o banco, volta inteira e marca a consulta", async () => {
    expect(await submit()).toEqual({ ok: true });
    const [row] = await db().select().from(intakes).where(eq(intakes.appointmentId, appointmentId));
    expect(row!.consentVersion).toBe(CONSENT_VERSION);
    expect(Buffer.from(row!.encryptedAnswers, "base64").toString("utf8")).not.toContain("Levotiroxina");
    expect((await readIntake(appointmentId))!.answers).toEqual(EXAMPLE_ANSWERS);
    expect((await findAppointment(db(), { id: appointmentId }))!.hasIntake).toBe(true);
  });

  it("não grava nada sem consentimento", async () => {
    expect(await submit({ consent: false })).toEqual({ ok: false, reason: "consent" });
    expect(await readIntake(appointmentId)).toBeNull();
  });

  it("aponta a primeira pergunta com problema", async () => {
    expect(await submit({ answers: { name: "Ana" } })).toEqual({ ok: false, reason: "invalid", fieldId: "birthDate" });
  });

  it("não substitui uma anamnese já enviada", async () => {
    await submit();
    expect(await submit({ answers: { ...EXAMPLE_ANSWERS, name: "Outra" } })).toEqual({ ok: false, reason: "already_submitted" });
    expect((await readIntake(appointmentId))!.answers.name).toBe(EXAMPLE_ANSWERS.name);
  });

  it("não aceita resposta para consulta cancelada", async () => {
    await cancelAppointment(appointmentId, "patient", NOW);
    expect(await submit()).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("limite de tentativas", () => {
  const limit = { max: 3, windowSeconds: 60 };

  it("barra depois do máximo e libera quando a janela acaba", async () => {
    const attempts = [];
    for (let index = 0; index < 4; index++) attempts.push(await withinLimit("codigo:ABC", limit, NOW));
    expect(attempts).toEqual([true, true, true, false]);
    expect(await withinLimit("codigo:XYZ", limit, NOW)).toBe(true);
    expect(await withinLimit("codigo:ABC", limit, new Date(NOW.getTime() + 60_000))).toBe(true);
  });

  it("conta certo com tentativas simultâneas", async () => {
    const results = await Promise.all(Array.from({ length: 10 }, () => withinLimit("rajada", limit, NOW)));
    expect(results.filter(Boolean)).toHaveLength(3);
  });
});
