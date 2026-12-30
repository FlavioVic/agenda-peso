import { describe, expect, test } from "vitest";
import type { NewAppointment } from "@/application/ports";
import type { Block } from "@/domain/scheduling/types";
import { appointment, at, book, change, DAY, NEXT_DAY, type OpenPractice, patient, uuid } from "./samples";

const block = (fromDay: string, toDay: string, changes: Partial<Block> = {}): Block => ({
  id: uuid(),
  fromDay,
  toDay,
  start: 480,
  end: 600,
  reason: "Curso",
  source: "manual",
  ...changes,
});

export function describeAgenda(open: OpenPractice) {
  describe("consultas", () => {
    test("recusa hora cruzada e aceita encostada", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { patientId } = await book(repositories);
        const tryAt = (start: number, end: number) =>
          repositories.appointments.add(appointment(patientId, { start, end }), change("08:01"));
        expect(await tryAt(630, 690)).toMatchObject({ ok: false, error: "slot_taken" });
        expect(await tryAt(570, 601)).toMatchObject({ ok: false, error: "slot_taken" });
        expect(await tryAt(610, 620)).toMatchObject({ ok: false, error: "slot_taken" });
        expect(await tryAt(540, 600)).toMatchObject({ ok: true });
        expect(await tryAt(660, 720)).toMatchObject({ ok: true });
      });
    });

    test("cancelada libera a hora; falta e atendida, não", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { id, patientId } = await book(repositories);
        const again = () => repositories.appointments.add(appointment(patientId), change("08:05"));
        await repositories.appointments.setStatus(id, "no_show", change("08:01", "professional"));
        expect((await again()).ok).toBe(false);
        await repositories.appointments.setStatus(id, "completed", change("08:02", "professional"));
        expect((await again()).ok).toBe(false);
        await repositories.appointments.setStatus(id, "cancelled", change("08:03"));
        expect((await again()).ok).toBe(true);
      });
    });

    test("a mesma chave de tentativa marca uma vez só, mesmo em outra hora", async () => {
      const { run } = await open();
      const [first, second] = await run(async (repositories) => {
        const { patientId, id, idempotencyKey } = await book(repositories);
        const repeated = appointment(patientId, { start: 900, end: 960, idempotencyKey });
        const result = await repositories.appointments.add(repeated, change("08:01"));
        expect(result.ok).toBe(false);
        return [id, (await repositories.appointments.findByKey(idempotencyKey))?.id];
      });
      expect(second).toBe(first);
      expect(await run(({ appointments }) => appointments.findByKey(uuid()))).toBeNull();
    });

    test("devolve o registro com o cadastro e a situação da anamnese", async () => {
      const { run } = await open();
      const owner = patient();
      const booked = await run((repositories) => book(repositories, { mode: "online" }, owner));
      const { patientId: _patientId, idempotencyKey: _key, ...kept } = booked;
      expect(await run(({ appointments }) => appointments.find(booked.id))).toEqual({
        ...kept,
        patient: { id: owner.id, name: owner.name, phone: owner.phone },
        status: "confirmed",
        cancelledBy: null,
        sequence: 0,
        intake: "not_started",
        saidComing: false,
        createdAt: at("08:00"),
      });
      expect(await run(({ appointments }) => appointments.find(uuid()))).toBeNull();
    });

    test.each(["confirmed", "no_show", "cancelled"] as const)(
      "move a partir de %s e volta a confirmada",
      async (from) => {
        const { run } = await open();
        await run(async (repositories) => {
          const { id } = await book(repositories);
          if (from !== "confirmed")
            await repositories.appointments.setStatus(id, from, change("08:01", "professional"));
          const before = await repositories.appointments.find(id);
          const moved = await repositories.appointments.move(
            id,
            { day: NEXT_DAY, start: 630, end: 690 },
            change("08:02"),
          );
          expect(moved.ok).toBe(true);
          expect(await repositories.appointments.find(id)).toEqual({
            ...before,
            day: NEXT_DAY,
            start: 630,
            end: 690,
            status: "confirmed",
            cancelledBy: null,
            sequence: before!.sequence + 1,
          });
        });
      },
    );

    test("ao mover, disputa a hora com as outras e nunca consigo mesma", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { id, patientId } = await book(repositories);
        await repositories.appointments.add(appointment(patientId, { start: 700, end: 760 }), change("08:00"));
        const to = (start: number) =>
          repositories.appointments.move(id, { day: DAY, start, end: start + 60 }, change("08:01"));
        expect(await to(680)).toMatchObject({ ok: false, error: "slot_taken" });
        expect((await repositories.appointments.find(id))?.start).toBe(600);
        expect((await to(620)).ok).toBe(true);
      });
    });

    test("guarda quem cancelou e esquece quando volta", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { id } = await book(repositories);
        await repositories.appointments.setStatus(id, "cancelled", change("08:01", "professional"));
        const cancelled = await repositories.appointments.find(id);
        expect(cancelled).toMatchObject({ status: "cancelled", cancelledBy: "professional", sequence: 1 });
        await repositories.appointments.setStatus(id, "confirmed", change("08:02", "professional"));
        const reopened = await repositories.appointments.find(id);
        expect(reopened).toMatchObject({ status: "confirmed", cancelledBy: null, sequence: 2 });
      });
    });

    test("o histórico traz cada mudança, da mais nova para a mais velha", async () => {
      const { run } = await open();
      const id = await run(async (repositories) => {
        const booked = await book(repositories);
        const { appointments } = repositories;
        await appointments.move(booked.id, { day: NEXT_DAY, start: 600, end: 660 }, change("09:00"));
        await appointments.setStatus(booked.id, "no_show", change("10:00", "professional"));
        await appointments.setStatus(booked.id, "confirmed", change("10:00", "professional"));
        await appointments.setStatus(booked.id, "completed", change("11:00", "professional"));
        await appointments.setStatus(booked.id, "cancelled", change("12:00", "professional"));
        return booked.id;
      });
      const changes = await run(({ appointments }) => appointments.changesSince(at("09:00")));
      expect(changes.map(({ type, at: moment, by }) => [type, moment, by])).toEqual([
        ["cancelled", at("12:00"), "professional"],
        ["completed", at("11:00"), "professional"],
        ["reopened", at("10:00"), "professional"],
        ["no_show", at("10:00"), "professional"],
        ["rescheduled", at("09:00"), "patient"],
      ]);
      expect(new Set(changes.map((entry) => entry.id)).size).toBe(5);
      expect(changes[0]!.appointment).toMatchObject({ id, day: NEXT_DAY, status: "cancelled" });
    });

    test("separa o que ainda não terminou do que ficou sem desfecho", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { appointments } = repositories;
        const add = (changes: Partial<NewAppointment>) => book(repositories, changes);
        const early = await add({ start: 480, end: 540 });
        const running = await add({ start: 600, end: 660 });
        const later = await add({ start: 700, end: 760 });
        const tomorrow = await add({ day: NEXT_DAY, start: 480, end: 540 });
        const yesterday = await add({ day: "2027-03-14", start: 900, end: 960 });
        const done = await add({ day: "2027-03-14", start: 700, end: 760 });
        await appointments.setStatus(done.id, "completed", change("09:00", "professional"));

        const ids = (rows: { id: string }[]) => rows.map(({ id }) => id);
        expect(ids(await appointments.unresolved({ day: DAY, start: 630 }))).toEqual([yesterday.id, early.id]);
        expect((await appointments.firstEndingAfter({ day: DAY, start: 630 }))?.id).toBe(running.id);
        // O fim não faz parte da consulta.
        expect((await appointments.firstEndingAfter({ day: DAY, start: 660 }))?.id).toBe(later.id);
        expect(ids(await appointments.unresolved({ day: DAY, start: 660 }))).toContain(running.id);
        await appointments.setStatus(later.id, "cancelled", change("09:00"));
        expect((await appointments.firstEndingAfter({ day: DAY, start: 660 }))?.id).toBe(tomorrow.id);
        expect(await appointments.firstEndingAfter({ day: "2027-03-17", start: 0 })).toBeNull();
        expect(ids(await appointments.between(DAY, NEXT_DAY))).toEqual([early.id, running.id, later.id, tomorrow.id]);
        expect(ids(await appointments.ofPatient(early.patientId))).toEqual([
          tomorrow.id,
          later.id,
          running.id,
          early.id,
          yesterday.id,
          done.id,
        ]);
      });
    });

    test("conta as confirmadas do número, em todos os cadastros dele", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const sibling = patient("Lia Prado");
        await book(repositories, { start: 480, end: 540 });
        const running = await book(repositories);
        await book(repositories, { start: 700, end: 760 }, sibling);
        await book(repositories, { start: 800, end: 860 }, patient("Rui Tavares", "11900000002"));
        const count = () => repositories.appointments.countUpcoming("11900000001", { day: DAY, start: 630 });
        expect(await count()).toBe(2);
        await repositories.appointments.setStatus(running.id, "cancelled", change("09:00"));
        expect(await count()).toBe(1);
      });
    });
  });

  describe("bloqueios e ajustes", () => {
    test("acha o bloqueio que encosta no período, mesmo começando antes dele", async () => {
      const { run } = await open();
      await run(async ({ blocks }) => {
        const holidays = block("2027-03-10", "2027-03-15");
        const afternoon = block(DAY, DAY, { start: 780, end: 900 });
        const outside = block("2027-03-20", "2027-03-21");
        for (const item of [outside, afternoon, holidays]) await blocks.add({ ...item, idempotencyKey: uuid() });
        expect(await blocks.between(DAY, NEXT_DAY)).toEqual([holidays, afternoon]);
        await blocks.remove(holidays.id);
        expect(await blocks.between(DAY, NEXT_DAY)).toEqual([afternoon]);
      });
    });

    test("o bloqueio se acha pela chave da tentativa, e só enquanto existe", async () => {
      const { run } = await open();
      const [made, idempotencyKey] = [block(DAY, DAY), uuid()];
      await run(async ({ blocks }) => {
        await blocks.add({ ...made, idempotencyKey });
        expect(await blocks.findByKey(idempotencyKey)).toEqual(made);
        expect(await blocks.findByKey(uuid())).toBeNull();
        await blocks.remove(made.id);
        expect(await blocks.findByKey(idempotencyKey)).toBeNull();
      });
    });

    test("feriado liberado não volta no mesmo ano", async () => {
      const { run } = await open();
      const holiday = block("2027-04-21", "2027-04-21", { start: 0, end: 1440, source: "holiday" });
      const april = await run(async ({ blocks }) => {
        await blocks.addHolidays(2027, [holiday]);
        await blocks.remove(holiday.id);
        await blocks.addHolidays(2027, [{ ...holiday, id: uuid() }]);
        await blocks.addHolidays(2028, [block("2028-04-21", "2028-04-21", { source: "holiday" })]);
        return [await blocks.between("2027-04-21", "2027-04-21"), await blocks.between("2028-04-21", "2028-04-21")];
      });
      expect(april.map((found) => found.length)).toEqual([0, 1]);
    });

    test("ajuste é gravado inteiro e lido igual", async () => {
      const { run } = await open();
      const settings = {
        rules: {
          weekHours: [
            [],
            [
              { start: 480, end: 720 },
              { start: 780, end: 1080 },
            ],
            [],
            [{ start: 600, end: 900 }],
            [],
            [],
            [],
          ],
          kinds: {
            first: { durationMinutes: 50, modes: ["in_person" as const] },
            return: { durationMinutes: 25, modes: ["in_person" as const, "online" as const] },
          },
          bufferMinutes: 10,
          noticeMinutes: 1440,
          changeNoticeMinutes: 720,
          horizonDays: 45,
          closesOnHolidays: false,
        },
        practice: {
          professionalName: "Marina Lopes",
          professionalCrn: "CRN-3 00000",
          privacyContact: "privacidade@exemplo.com.br",
          city: "São Paulo",
          address: null,
          meetingUrl: "https://chamada.exemplo.com.br/sala",
          phone: "11900000000",
        },
      };
      const { revision } = await run((repositories) => repositories.settings.read());
      await run((repositories) => repositories.settings.save(settings));
      await run((repositories) => repositories.settings.save(settings));
      const stored = await run((repositories) => repositories.settings.read());
      expect(stored).toEqual({ ...settings, revision: revision + 2 });
    });
  });
}
