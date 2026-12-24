import { describe, expect, test } from "vitest";
import { fail, ok } from "@/domain/result";
import { appointment, book, change, notice, type OpenPractice, patient } from "./samples";

export function describeTransactions(open: OpenPractice) {
  describe("transação", () => {
    test("erro no meio não deixa rastro em nenhuma tabela", async () => {
      const { run, changeAgenda } = await open();
      const owner = patient();
      for (const start of [run, changeAgenda]) {
        const attempt = start(async (repositories) => {
          const { id } = await book(repositories, {}, owner);
          await repositories.notices.enqueue([notice(id)]);
          await repositories.notes.save({ appointmentId: id, text: "x", revision: 1, savedAt: change("08:00").at });
          throw new Error("caiu no meio");
        });
        await expect(attempt).rejects.toThrow("caiu no meio");
      }

      const left = await run(async ({ patients, appointments, notices }) => ({
        patients: await patients.search("", { day: "2027-01-01", start: 0 }),
        appointments: await appointments.between("2027-01-01", "2027-12-31"),
        changes: await appointments.changesSince("2027-01-01T00:00:00.000Z"),
        notices: await notices.openForPatients(),
      }));
      expect(left).toEqual({ patients: [], appointments: [], changes: [], notices: [] });
    });

    test("recusa devolve o motivo e também desfaz", async () => {
      const { run } = await open();
      const owner = patient();
      const refused = await run(async ({ patients }) => {
        await patients.findOrAdd(owner);
        return fail("too_many", { retryAt: "2027-03-15T09:00:00.000Z" });
      });
      expect(refused).toEqual({ ok: false, error: "too_many", retryAt: "2027-03-15T09:00:00.000Z" });
      expect(await run(({ patients }) => patients.find(owner.id))).toBeNull();
    });

    test("recusa de horário tratada pelo caso de uso não impede o resto de valer", async () => {
      const { changeAgenda, run } = await open();
      await changeAgenda(async (repositories) => {
        const { patientId } = await book(repositories);
        expect((await repositories.appointments.add(appointment(patientId), change("08:01"))).ok).toBe(false);
        await repositories.appointments.add(appointment(patientId, { start: 700, end: 760 }), change("08:02"));
        return ok(null);
      });
      const kept = await run(({ appointments }) => appointments.between("2027-03-15", "2027-03-15"));
      expect(kept.map(({ start }) => start)).toEqual([600, 700]);
    });

    test("quem confere e depois grava decide sobre a agenda como ela está, com 20 pedidos juntos", async () => {
      const { run, changeAgenda } = await open();
      const { id: patientId } = await run(({ patients }) => patients.findOrAdd(patient()));
      const attempts = Array.from({ length: 20 }, () =>
        changeAgenda(async ({ appointments }) => {
          const taken = await appointments.between("2027-03-15", "2027-03-15");
          await new Promise((resolve) => setTimeout(resolve, 1));
          const start = 480 + taken.length * 30;
          return appointments.add(appointment(patientId, { start, end: start + 30 }), change("08:00"));
        }),
      );
      const results = await Promise.all(attempts);
      expect(results.every((result) => result.ok)).toBe(true);
    });

    test("mexer no que foi devolvido não muda o que está guardado", async () => {
      const { run } = await open();
      const settings = await run((repositories) => repositories.settings.read());
      const before = structuredClone(settings);
      settings.practice.city = "Outra";
      settings.rules.weekHours[1]!.push({ start: 0, end: 30 });
      expect(await run((repositories) => repositories.settings.read())).toEqual(before);
    });
  });
}
