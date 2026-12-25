import { describe, expect, test } from "vitest";
import type { Day, Instant } from "@/domain/scheduling/types";
import { purgeExpired } from "@/infrastructure/postgres";
import { patient, uuid } from "../../unit/memory/contract/samples";
import { prepareTestDatabase } from "../repositories/database";
import { at10, by, kept, visitWithIntake } from "./visits";

const database = prepareTestDatabase();
const purge = (now: Instant) => purgeExpired(database.application, now);

describe("respostas de consulta que não aconteceu", () => {
  test.each(["cancelled", "no_show"] as const)(
    "%s: ficam até 30 dias do horário e saem no minuto seguinte",
    async (status) => {
      const { unitOfWork } = await database.createPractice();
      const visit = await unitOfWork.run((repositories) => visitWithIntake(repositories, "2026-01-05", status));

      await purge(at10("2026-02-04", -1));
      expect(await unitOfWork.run((all) => kept(all, visit))).toEqual({ intake: true, consent: true, draft: false });
      await purge(at10("2026-02-04", 1));
      expect(await unitOfWork.run((all) => kept(all, visit))).toEqual({ intake: false, consent: false, draft: false });
      // A consulta continua no histórico da agenda, sem anamnese.
      expect(await unitOfWork.run(({ appointments }) => appointments.find(visit.id))).toMatchObject({
        status,
        intake: "not_started",
      });
    },
  );

  test("confirmada que passou e atendida ficam, por mais velhas que sejam", async () => {
    const { unitOfWork } = await database.createPractice();
    const visits = await unitOfWork.run(async (repositories) => [
      await visitWithIntake(repositories, "2020-01-06", "confirmed"),
      await visitWithIntake(repositories, "2020-01-07", "completed"),
    ]);
    await purge(at10("2026-02-04"));
    for (const visit of visits) {
      expect(await unitOfWork.run((all) => kept(all, visit))).toMatchObject({ intake: true, consent: true });
    }
  });

  test("falta com anotação e cancelada com medida no mesmo dia ficam, e a limpeza diz quais são", async () => {
    const { unitOfWork } = await database.createPractice();
    const [noted, measured, otherDay] = await unitOfWork.run(async (repositories) => {
      const withNote = await visitWithIntake(repositories, "2026-01-05", "no_show");
      await repositories.notes.save({
        appointmentId: withNote.id,
        text: "veio",
        revision: 1,
        savedAt: at10("2026-01-05"),
      });
      const weigh = (patientId: string, day: Day) =>
        repositories.measurements.add(
          [{ id: uuid(), patientId, measureId: "weight", day, value: 71.4, method: null }],
          uuid(),
        );
      const lia = { ...patient("Lia Prado"), createdAt: at10("2026-01-01") };
      const withMeasure = await visitWithIntake(repositories, "2026-01-06", "cancelled", lia);
      await weigh(withMeasure.patientId, "2026-01-06");
      const rui = { ...patient("Rui Tavares"), createdAt: at10("2026-01-01") };
      const unrelated = await visitWithIntake(repositories, "2026-01-07", "cancelled", rui);
      await weigh(unrelated.patientId, "2026-01-08");
      return [withNote, withMeasure, unrelated] as const;
    });

    const report = await purge(at10("2026-02-10"));

    expect(await unitOfWork.run((all) => kept(all, noted))).toEqual({ intake: true, consent: true, draft: false });
    expect(await unitOfWork.run((all) => kept(all, measured))).toEqual({ intake: true, consent: true, draft: false });
    expect(await unitOfWork.run((all) => kept(all, otherDay))).toMatchObject({ intake: false, consent: false });
    expect(report.keptVisits).toEqual(expect.arrayContaining([noted.id, measured.id]));
    expect(report.keptVisits).not.toContain(otherDay.id);
    const note = await unitOfWork.run(({ notes }) => notes.find(noted.id));
    expect(note?.text).toBe("veio");
  });

  test("falta remarcada conta do horário novo", async () => {
    const { unitOfWork } = await database.createPractice();
    const visit = await unitOfWork.run(async (repositories) => {
      const missed = await visitWithIntake(repositories, "2026-01-05", "no_show");
      const { appointments } = repositories;
      await appointments.move(missed.id, { day: "2026-02-20", start: 600, end: 660 }, by("2026-01-06"));
      return missed;
    });
    await purge(at10("2026-02-05"));
    expect(await unitOfWork.run((all) => kept(all, visit))).toEqual({ intake: true, consent: true, draft: true });

    await unitOfWork.run(({ appointments }) => appointments.setStatus(visit.id, "no_show", by("2026-02-20")));
    await purge(at10("2026-03-22", -1));
    expect(await unitOfWork.run((all) => kept(all, visit))).toMatchObject({ intake: true });
    await purge(at10("2026-03-22", 1));
    expect(await unitOfWork.run((all) => kept(all, visit))).toMatchObject({ intake: false });
  });

  test("quem está anotando no instante da limpeza não perde a anamnese", async () => {
    const { unitOfWork } = await database.createPractice();
    const visit = await unitOfWork.run((repositories) => visitWithIntake(repositories, "2026-01-05", "no_show"));
    let finish = () => {};
    const typing = new Promise<void>((resolve) => (finish = resolve));
    let started = () => {};
    const written = new Promise<void>((resolve) => (started = resolve));
    const saving = unitOfWork.run(async ({ notes }) => {
      await notes.save({ appointmentId: visit.id, text: "veio", revision: 1, savedAt: at10("2026-01-05") });
      started();
      await typing;
    });
    await written;

    const db = database.open({ max: 1 });
    const [backend] = await db.$client`select pg_backend_pid() as pid`;
    const purging = purgeExpired(db, at10("2026-02-10"));
    // A anotação só termina depois que a limpeza já escolheu esta consulta e está parada, esperando por ela.
    const blockers = async () => (await database.owner`select unnest(pg_blocking_pids(${backend!.pid}))`).length;
    await expect.poll(blockers).toBe(1);
    finish();
    await saving;
    expect((await purging).keptVisits).toContain(visit.id);
    expect(await unitOfWork.run((all) => kept(all, visit))).toMatchObject({ intake: true, consent: true });
  });
});

test("a aplicação não consegue adiantar o relógio para apagar antes da hora", async () => {
  const { unitOfWork } = await database.createPractice();
  const visit = await unitOfWork.run((repositories) => visitWithIntake(repositories, "2027-06-07", "cancelled"));
  await expect(purge(at10("2027-12-01"))).rejects.toThrow();
  expect(await unitOfWork.run((all) => kept(all, visit))).toMatchObject({ intake: true });
});
