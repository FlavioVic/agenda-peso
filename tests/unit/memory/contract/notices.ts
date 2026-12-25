import { describe, expect, test } from "vitest";
import { at, book, notice, type OpenPractice, uuid } from "./samples";

export function describeNotices(open: OpenPractice) {
  describe("avisos", () => {
    test("o mesmo fato avisa uma vez só", async () => {
      const { run } = await open();
      const { id } = await run((repositories) => book(repositories));
      const first = notice(id, { key: "booked:1", kind: "booked" });
      const repeated = { ...notice(id), key: first.key };
      await run(({ notices }) => notices.enqueue([first]));
      await run(({ notices }) => notices.enqueue([repeated, notice(id, { dueAt: at("07:00") })]));
      const waiting = await run(({ notices }) => notices.openForPatients());
      expect(waiting.map(({ kind }) => kind)).toEqual(["reminder", "booked"]);
      const { appointmentId: _appointmentId, ...kept } = first;
      expect(waiting[1]).toMatchObject({ ...kept, status: "pending", attempts: 0, appointment: { id } });
      expect(await run(({ notices }) => notices.find(repeated.id))).toBeNull();
    });

    test("só conta como aberto o que ainda não saiu", async () => {
      const { run } = await open();
      await run(async (repositories) => {
        const { id } = await book(repositories);
        const { notices } = repositories;
        const [reminder, booked, near] = [
          notice(id),
          notice(id, { kind: "booked", dueAt: at("09:00") }),
          notice(id, { kind: "near_change" }),
        ];
        await notices.enqueue([reminder, booked, near]);
        await notices.setStatus(reminder.id, "prepared", at("08:10"));
        expect((await notices.findOpen(id, "reminder"))?.status).toBe("prepared");
        expect((await notices.openForPatients()).map((item) => item.id)).toEqual([reminder.id, booked.id]);
        await notices.setStatus(reminder.id, "sent", at("08:20"));
        expect(await notices.findOpen(id, "reminder")).toBeNull();
        await notices.dismissOpen(id, ["booked", "reminder"], at("08:30"));
        expect((await notices.find(booked.id))?.status).toBe("dismissed");
        expect((await notices.find(reminder.id))?.status).toBe("sent");
        expect((await notices.find(near.id))?.status).toBe("pending");
        expect(await notices.findOpen(uuid(), "booked")).toBeNull();
      });
    });

    test("só o que está pendente se pega para mandar", async () => {
      const { run } = await open();
      const claimed = await run(async (repositories) => {
        const { id } = await book(repositories);
        const [waiting, prepared] = [1, 2].map(() => notice(id, { kind: "near_change", dueAt: at("08:00") }));
        await repositories.notices.enqueue([waiting!, prepared!]);
        await repositories.notices.setStatus(prepared!.id, "prepared", at("08:10"));
        const asked = { kinds: ["near_change" as const], now: at("09:00"), leaseUntil: at("09:05"), limit: 5 };
        return { found: await repositories.notices.claim(asked), waiting: waiting!.id };
      });
      expect(claimed.found.map(({ id }) => id)).toEqual([claimed.waiting]);
    });

    test("dois despachantes juntos nunca pegam o mesmo aviso", async () => {
      const { run } = await open();
      const ids = await run(async (repositories) => {
        const { id } = await book(repositories);
        const due = Array.from({ length: 6 }, (_, index) =>
          notice(id, { kind: "near_change", dueAt: at(`08:0${index}`) }),
        );
        const later = notice(id, { kind: "near_change", dueAt: at("18:00") });
        await repositories.notices.enqueue([...due, later, notice(id)]);
        return due.map((item) => item.id);
      });
      const claim = (now: string, leaseUntil: string) =>
        run(({ notices }) =>
          notices.claim({ kinds: ["near_change"], now: at(now), leaseUntil: at(leaseUntil), limit: 4 }),
        );
      const batches = await Promise.all([claim("09:00", "09:05"), claim("09:00", "09:05")]);
      expect(
        batches
          .flat()
          .map(({ id }) => id)
          .sort(),
      ).toEqual(ids.toSorted());
      expect(batches.flat().every(({ attempts }) => attempts === 1)).toBe(true);
      expect(await claim("09:04", "09:10")).toEqual([]);

      const [sent, postponed] = ids;
      await run(({ notices }) => notices.setStatus(sent!, "sent", at("09:01")));
      await run(({ notices }) => notices.postpone(postponed!, at("09:20")));
      const retried = await claim("09:05", "09:25");
      expect(retried.map(({ id }) => id)).toEqual(ids.slice(2));
      expect(retried.every(({ attempts }) => attempts === 2)).toBe(true);
      expect((await claim("09:20", "09:30")).map(({ id }) => id)).toEqual([postponed]);
    });
  });
}
