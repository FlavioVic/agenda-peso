import { describe, expect, test } from "vitest";
import type { Repositories } from "@/application/ports";
import { fail } from "@/domain/result";
import {
  appointment,
  at,
  book,
  change,
  DAY,
  digest,
  NEXT_DAY,
  notice,
  patient,
  uuid,
} from "../../unit/memory/contract/samples";
import { prepareTestDatabase } from "./database";

const database = prepareTestDatabase();

/** Todos partem juntos, cada um na sua conexão. */
const together = <T>(count: number, work: (index: number) => Promise<T>) =>
  Promise.all(Array.from({ length: count }, (_, index) => work(index)));

const accepted = (results: { ok: boolean }[]) => results.filter((result) => result.ok).length;

const allOn = ({ appointments }: Repositories) => appointments.between(DAY, NEXT_DAY);

describe("cinquenta pessoas na mesma hora", () => {
  test("com a trava, quem confere antes de gravar vê a agenda como ela está, e só uma vence", async () => {
    const { unitOfWork } = await database.createPractice();
    const { id: patientId } = await unitOfWork.run(({ patients }) => patients.findOrAdd(patient()));
    const conflicts: number[] = [];

    const results = await together(50, (index) =>
      unitOfWork.changeAgenda(async (repositories) => {
        if ((await allOn(repositories)).length > 0) return fail("slot_taken");
        const added = await repositories.appointments.add(appointment(patientId), change("08:00"));
        if (!added.ok) conflicts.push(index);
        return added;
      }),
    );

    expect(accepted(results)).toBe(1);
    // Ninguém chegou a bater na regra do banco: a conferência já respondia certo.
    expect(conflicts).toEqual([]);
    expect(await unitOfWork.run(allOn)).toHaveLength(1);
  });

  test("sem a trava, o banco sozinho deixa passar uma só", async () => {
    const { unitOfWork } = await database.createPractice();
    const { id: patientId } = await unitOfWork.run(({ patients }) => patients.findOrAdd(patient()));

    const results = await together(50, () =>
      unitOfWork.run(({ appointments }) => appointments.add(appointment(patientId), change("08:00"))),
    );

    expect(accepted(results)).toBe(1);
    expect(results.filter((result) => !result.ok).every((result) => result.error === "slot_taken")).toBe(true);
    expect(await unitOfWork.run(allOn)).toHaveLength(1);
  });

  test("horas diferentes entram todas", async () => {
    const { unitOfWork } = await database.createPractice();
    const results = await together(40, (index) =>
      unitOfWork.changeAgenda(async (repositories) => {
        const { id } = await repositories.patients.findOrAdd(patient(`Paciente ${index}`, `119000000${10 + index}`));
        const start = index * 30;
        return repositories.appointments.add(appointment(id, { start, end: start + 30 }), change("08:00"));
      }),
    );
    expect(accepted(results)).toBe(40);
  });
});

test("a mesma tentativa, repetida dez vezes ao mesmo tempo em horas diferentes, marca uma consulta", async () => {
  const { unitOfWork } = await database.createPractice();
  const { id: patientId } = await unitOfWork.run(({ patients }) => patients.findOrAdd(patient()));
  const idempotencyKey = uuid();
  const results = await together(10, (index) =>
    unitOfWork.run(({ appointments }) =>
      appointments.add(
        appointment(patientId, { idempotencyKey, start: 480 + index * 60, end: 540 + index * 60 }),
        change("08:00"),
      ),
    ),
  );
  expect(accepted(results)).toBe(1);
  expect(await unitOfWork.run(allOn)).toHaveLength(1);
});

test.each(["no_show", "cancelled"] as const)(
  "consulta movida a partir de %s volta a confirmada e disputa a hora como qualquer outra",
  async (status) => {
    const { unitOfWork } = await database.createPractice();
    const { id, patientId } = await unitOfWork.run(async (repositories) => {
      const booked = await book(repositories);
      await repositories.appointments.setStatus(booked.id, status, change("08:01", "professional"));
      return booked;
    });
    const slot = { day: NEXT_DAY, start: 600, end: 660 };

    const results = await together(20, (index) =>
      unitOfWork.changeAgenda(({ appointments }) =>
        index === 10
          ? appointments.move(id, slot, change("09:00", "professional"))
          : appointments.add(appointment(patientId, slot), change("09:00")),
      ),
    );

    expect(accepted(results)).toBe(1);
    const [winner, ...others] = await unitOfWork.run(({ appointments }) => appointments.between(NEXT_DAY, NEXT_DAY));
    expect(others).toEqual([]);
    expect(winner).toMatchObject({ status: "confirmed", cancelledBy: null });
    expect(winner!.id === id).toBe(results[10]!.ok);
  },
);

test("duas remarcações para a mesma hora livre: uma fica onde estava", async () => {
  const { unitOfWork } = await database.createPractice();
  const [first, second] = await unitOfWork.run(async (repositories) => [
    await book(repositories, { start: 480, end: 540 }),
    await book(repositories, { start: 600, end: 660 }),
  ]);
  const results = await Promise.all(
    [first!, second!].map(({ id }) =>
      unitOfWork.run(({ appointments }) =>
        appointments.move(id, { day: NEXT_DAY, start: 600, end: 660 }, change("09:00")),
      ),
    ),
  );
  expect(accepted(results)).toBe(1);
  const days = (await unitOfWork.run(allOn)).map(({ day }) => day);
  expect(days).toEqual([DAY, NEXT_DAY]);
});

test("a trava é de cada profissional: um não espera pelo outro", async () => {
  const [mine, other] = [await database.createPractice(), await database.createPractice()];
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const waiting = mine.unitOfWork.changeAgenda(() => held);
  await other.unitOfWork.changeAgenda(allOn);

  let entered = false;
  const queued = mine.unitOfWork.changeAgenda(async () => void (entered = true));
  await mine.unitOfWork.run(allOn);
  expect(entered).toBe(false);
  release();
  await Promise.all([waiting, queued]);
  expect(entered).toBe(true);
});

test("o mesmo cadastro, pedido vinte vezes ao mesmo tempo, é um só", async () => {
  const { unitOfWork } = await database.createPractice();
  const found = await together(20, () => unitOfWork.run(({ patients }) => patients.findOrAdd(patient())));
  expect(new Set(found.map(({ id }) => id)).size).toBe(1);
  expect(await unitOfWork.run(({ patients }) => patients.samePhone("11900000001"))).toHaveLength(1);
});

test("dois aparelhos na mesma revisão: um grava, o outro recebe conflito", async () => {
  const { unitOfWork } = await database.createPractice();
  const { id: appointmentId } = await unitOfWork.run((repositories) => book(repositories));

  for (const revision of [1, 2, 3]) {
    const drafts = await together(5, (index) =>
      unitOfWork.run(({ drafts: repository }) =>
        repository.save({
          appointmentId,
          answers: { goal: `aparelho ${index}` },
          screenId: "goals",
          revision,
          savedAt: at("09:00"),
        }),
      ),
    );
    expect(accepted(drafts)).toBe(1);
    const draft = await unitOfWork.run(({ drafts: repository }) => repository.find(appointmentId));
    expect(draft!.answers).toEqual({ goal: `aparelho ${drafts.findIndex((result) => result.ok)}` });

    const notes = await together(5, (index) =>
      unitOfWork.run(({ notes: repository }) =>
        repository.save({ appointmentId, text: `texto ${index}`, revision, savedAt: at("09:00") }),
      ),
    );
    expect(accepted(notes)).toBe(1);

    const versions = await together(5, () =>
      unitOfWork.run(({ intakes }) =>
        intakes.append({
          appointmentId,
          version: revision,
          answers: { goal: "igual" },
          consentVersion: "2026-12-24",
          submittedAt: at("09:00"),
        }),
      ),
    );
    expect(accepted(versions)).toBe(1);
  }
  const sent = await unitOfWork.run(({ intakes }) => intakes.ofAppointment(appointmentId));
  expect(sent.map(({ version }) => version)).toEqual([3, 2, 1]);
});

test("o mesmo código de recuperação, usado dez vezes ao mesmo tempo, vale uma", async () => {
  const { unitOfWork } = await database.createPractice();
  const code = digest();
  await unitOfWork.run(({ account }) => account.replaceRecoveryCodes([code, digest()]));
  const used = await together(10, () => unitOfWork.run(({ account }) => account.useRecoveryCode(code, at("09:00"))));
  expect(used.filter(Boolean)).toHaveLength(1);
});

describe("avisos", () => {
  test("cinco despachantes dividem a fila sem repetir aviso, e o que caiu volta quando a reserva vence", async () => {
    const { unitOfWork } = await database.createPractice();
    await unitOfWork.run(async (repositories) => {
      const { id } = await book(repositories);
      await repositories.notices.enqueue(Array.from({ length: 30 }, () => notice(id, { kind: "near_change" })));
    });
    const claimAt = (now: string, leaseUntil: string) =>
      together(5, () =>
        unitOfWork.run(({ notices }) =>
          notices.claim({ kinds: ["near_change"], now: at(now), leaseUntil: at(leaseUntil), limit: 10 }),
        ),
      );

    const first = (await claimAt("09:00", "09:05")).flat();
    expect(new Set(first.map(({ id }) => id)).size).toBe(first.length);
    const rest = (await claimAt("09:01", "09:06")).flat();
    const all = [...first, ...rest].map(({ id }) => id);
    expect(all).toHaveLength(30);
    expect(new Set(all).size).toBe(30);

    expect((await claimAt("09:04", "09:09")).flat()).toEqual([]);
    const retried = (await claimAt("09:06", "09:11")).flat();
    expect(retried.length).toBeGreaterThan(0);
    expect(retried.every(({ attempts }) => attempts === 2)).toBe(true);
  });

  test("o mesmo fato, contado dez vezes ao mesmo tempo, gera um aviso", async () => {
    const { unitOfWork } = await database.createPractice();
    const { id } = await unitOfWork.run((repositories) => book(repositories));
    await together(10, () =>
      unitOfWork.run(({ notices }) =>
        notices.enqueue([notice(id, { key: "lembrete:1" }), notice(id, { key: "lembrete:1" })]),
      ),
    );
    expect(await unitOfWork.run(({ notices }) => notices.openForPatients())).toHaveLength(1);
  });
});

test("os feriados do ano entram uma vez, mesmo com duas abas abertas", async () => {
  const { unitOfWork } = await database.createPractice();
  await together(5, () =>
    unitOfWork.run(({ blocks }) =>
      blocks.addHolidays(2027, [
        {
          id: uuid(),
          fromDay: "2027-04-21",
          toDay: "2027-04-21",
          start: 0,
          end: 1440,
          reason: "Tiradentes",
          source: "holiday",
        },
      ]),
    ),
  );
  expect(await unitOfWork.run(({ blocks }) => blocks.between("2027-01-01", "2027-12-31"))).toHaveLength(1);
});
