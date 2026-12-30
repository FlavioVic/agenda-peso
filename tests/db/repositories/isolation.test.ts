import { randomUUID } from "node:crypto";
import { beforeAll, expect, test } from "vitest";
import type { Repositories } from "@/application/ports";
import {
  at,
  auditEntry,
  book,
  change,
  DAY,
  digest,
  link,
  notice,
  patient,
  staffSession,
} from "../../unit/memory/contract/samples";
import { type Practice, prepareTestDatabase } from "./database";

const database = prepareTestDatabase();
let mine: Practice;
let other: Practice;
let ids: Awaited<ReturnType<typeof fill>>;

/** Uma linha de cada coisa. Os dois consultórios têm paciente com o mesmo nome e número, na mesma hora. */
async function fill(repositories: Repositories) {
  const { id: appointmentId, patientId, idempotencyKey } = await book(repositories);
  const measurementId = randomUUID();
  const blockId = randomUUID();
  const code = digest();
  const [access, session, queued] = [link(appointmentId), staffSession(), notice(appointmentId)];
  await repositories.tokens.add(access);
  await repositories.sessions.add(session);
  await repositories.notices.enqueue([queued]);
  const text = { appointmentId, text: "nota", revision: 1, savedAt: at("09:00") };
  await repositories.notes.save(text);
  await repositories.agreements.save(text);
  await repositories.measurements.add(
    [{ id: measurementId, patientId, measureId: "weight", day: DAY, value: 71.4, method: "balança" }],
    randomUUID(),
  );
  const answers = { goals: ["energy"] };
  await repositories.drafts.save({ appointmentId, answers, screenId: "goals", revision: 1, savedAt: at("09:00") });
  for (const version of [1, 2]) {
    await repositories.intakes.append({
      appointmentId,
      version,
      answers,
      consentVersion: "2026-12-24",
      submittedAt: at("09:00"),
    });
  }
  await repositories.consents.add({
    appointmentId,
    version: "2026-12-24",
    textHash: digest(),
    mode: "online",
    acceptedAt: at("09:00"),
  });
  await repositories.blocks.add({
    id: blockId,
    idempotencyKey: randomUUID(),
    fromDay: DAY,
    toDay: DAY,
    start: 0,
    end: 60,
    reason: "Curso",
    source: "manual",
  });
  await repositories.audit.append(auditEntry({ subject: { type: "appointment", id: appointmentId } }));
  await repositories.account.replaceRecoveryCodes([code]);
  return { appointmentId, patientId, idempotencyKey, measurementId, blockId, code, access, session, queued };
}

beforeAll(async () => {
  mine = await database.createPractice();
  other = await database.createPractice();
  ids = await other.unitOfWork.run(fill);
});

test("com os ids do outro consultório na mão, nada aparece", async () => {
  const { appointmentId, patientId } = ids;
  const moment = { day: DAY, start: 0 };
  const seen = await mine.unitOfWork.run(async (my) => ({
    visit: await my.appointments.find(appointmentId),
    byKey: await my.appointments.findByKey(ids.idempotencyKey),
    between: await my.appointments.between(DAY, DAY),
    next: await my.appointments.firstEndingAfter(moment),
    unresolved: await my.appointments.unresolved({ day: "2028-01-01", start: 0 }),
    changes: await my.appointments.changesSince("2000-01-01T00:00:00.000Z"),
    visits: await my.appointments.ofPatient(patientId),
    upcoming: await my.appointments.countUpcoming("11900000001", moment),
    patient: await my.patients.find(patientId),
    samePhone: await my.patients.samePhone("11900000001"),
    search: await my.patients.search("", moment),
    measurement: await my.measurements.find(ids.measurementId),
    measurements: await my.measurements.ofPatient(patientId),
    note: await my.notes.find(appointmentId),
    notes: await my.notes.ofPatient(patientId),
    agreement: await my.agreements.find(appointmentId),
    agreements: await my.agreements.ofPatient(patientId),
    intakes: await my.intakes.ofAppointment(appointmentId),
    patientIntakes: await my.intakes.ofPatient(patientId),
    corrected: await my.intakes.correctedSince("2000-01-01T00:00:00.000Z"),
    draft: await my.drafts.find(appointmentId),
    consent: await my.consents.latest(appointmentId),
    token: await my.tokens.find(ids.access.hash, at("09:00")),
    tokens: await my.tokens.active(appointmentId, at("09:00")),
    session: await my.sessions.find(ids.session.hash, at("09:00")),
    sessions: await my.sessions.active(at("09:00")),
    notice: await my.notices.find(ids.queued.id),
    openNotice: await my.notices.findOpen(appointmentId, "reminder"),
    notices: await my.notices.openForPatients(),
    blocks: await my.blocks.between(DAY, DAY),
    trail: await my.audit.ofAppointment(appointmentId),
    recent: await my.audit.recent(50),
  }));
  for (const [name, value] of Object.entries(seen)) {
    expect([name, Array.isArray(value) ? value.length : value]).toEqual([
      name,
      name === "upcoming" || Array.isArray(value) ? 0 : null,
    ]);
  }
});

test("e nada do outro muda", async () => {
  const snapshot = () =>
    other.unitOfWork.run(async (their) => ({
      visit: await their.appointments.find(ids.appointmentId),
      patient: await their.patients.find(ids.patientId),
      measurement: await their.measurements.find(ids.measurementId),
      draft: await their.drafts.find(ids.appointmentId),
      token: await their.tokens.find(ids.access.hash, at("09:00")),
      session: await their.sessions.find(ids.session.hash, at("09:00")),
      notice: await their.notices.find(ids.queued.id),
      blocks: await their.blocks.between(DAY, DAY),
    }));
  const before = await snapshot();
  const { appointmentId } = ids;

  await mine.unitOfWork.run(async (my) => {
    await my.patients.update({ id: ids.patientId, name: "Trocado", phone: "11900000009", key: "trocado" });
    await my.measurements.remove(ids.measurementId);
    await my.drafts.remove(appointmentId);
    await my.tokens.revoke([ids.access.hash], at("09:00"));
    await my.tokens.setExpiry(appointmentId, "link", at("08:01"));
    await my.sessions.end(ids.session.id, at("09:00"));
    await my.sessions.touch(ids.session.id, at("08:01"));
    await my.sessions.endOthers(randomUUID(), at("09:00"));
    await my.notices.setStatus(ids.queued.id, "sent", at("09:00"));
    await my.notices.postpone(ids.queued.id, at("10:00"));
    await my.notices.dismissOpen(appointmentId, ["reminder"], at("09:00"));
    await my.blocks.remove(ids.blockId);
    await my.account.replaceRecoveryCodes([]);
    expect(await my.account.useRecoveryCode(ids.code, at("09:00"))).toBe(false);
    const note = { appointmentId, text: "por cima", revision: 2, savedAt: at("10:00") };
    expect((await my.notes.save(note)).ok).toBe(false);
    expect((await my.agreements.save(note)).ok).toBe(false);
  });
  await expect(
    mine.unitOfWork.run(({ appointments }) => appointments.setStatus(appointmentId, "cancelled", change("09:00"))),
  ).rejects.toThrow();
  await expect(
    mine.unitOfWork.run(({ appointments }) =>
      appointments.move(appointmentId, { day: DAY, start: 0, end: 60 }, change("09:00")),
    ),
  ).rejects.toThrow();

  expect(await snapshot()).toEqual(before);
  expect(await other.unitOfWork.run(({ account }) => account.useRecoveryCode(ids.code, at("09:00")))).toBe(true);
});

test("o mesmo nome, número e hora existem nos dois sem se esbarrar", async () => {
  const { id } = await mine.unitOfWork.run((my) => my.patients.findOrAdd(patient()));
  expect(id).not.toBe(ids.patientId);
  await mine.unitOfWork.run((my) => book(my));
});
