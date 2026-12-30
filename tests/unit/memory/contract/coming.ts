import { describe, expect, test } from "vitest";
import { book, change, DAY, type OpenPractice, patient } from "./samples";

export function describeComing(open: OpenPractice) {
  describe("quem vem", () => {
    test("dizer que vem vale para a hora em que foi dito", async () => {
      const { run } = await open();
      const { id } = await run((repositories) => book(repositories));
      await run(({ appointments }) => appointments.markComing(id));
      expect(await run(({ appointments }) => appointments.find(id))).toMatchObject({ saidComing: true, sequence: 0 });
      await run(({ appointments }) => appointments.move(id, { day: DAY, start: 900, end: 960 }, change("08:05")));
      expect((await run(({ appointments }) => appointments.find(id)))?.saidComing).toBe(false);
    });

    test("as próximas de um telefone: só as confirmadas que ainda não começaram, em ordem", async () => {
      const { run } = await open();
      const owner = patient();
      const [later, sooner] = await run(async (repositories) => {
        const last = await book(repositories, { start: 900, end: 960 }, owner);
        const first = await book(repositories, { start: 660, end: 720 }, owner);
        await book(repositories, { start: 480, end: 540 }, owner);
        const cancelled = await book(repositories, { start: 780, end: 840 }, owner);
        await repositories.appointments.setStatus(cancelled.id, "cancelled", change("08:01"));
        await book(repositories, { start: 1000, end: 1060 }, patient("Rui Tavares", "11900000002"));
        return [last.id, first.id];
      });
      const found = await run(({ appointments }) => appointments.upcomingOf(owner.phone, { day: DAY, start: 600 }));
      expect(found.map(({ id }) => id)).toEqual([sooner, later]);
    });
  });
}
