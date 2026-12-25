import { describe, expect, test } from "vitest";
import type { Instant } from "@/domain/scheduling/types";
import { purgeExpired } from "@/infrastructure/postgres";
import { appointment, digest, link, notice, patient, staffSession, uuid } from "../../unit/memory/contract/samples";
import { prepareTestDatabase } from "../repositories/database";
import { at10, by, kept, type Visit, visitWithIntake } from "./visits";

const database = prepareTestDatabase();
const purge = (now: Instant) => purgeExpired(database.application, now);

test("rascunho sai 7 dias depois do horário, seja qual for o estado", async () => {
  const { unitOfWork } = await database.createPractice();
  const visits = await unitOfWork.run(async (repositories) => {
    const all: Visit[] = [];
    for (const [index, status] of (["confirmed", "completed", "no_show", "cancelled"] as const).entries()) {
      const owner = { ...patient(`Paciente ${status}`), createdAt: at10("2026-01-01") };
      const day = "2026-01-05";
      const { id: patientId } = await repositories.patients.findOrAdd(owner);
      const visit = appointment(patientId, { day, start: 600 + index, end: 601 + index });
      await repositories.appointments.add(visit, by(day));
      if (status !== "confirmed") await repositories.appointments.setStatus(visit.id, status, by(day));
      await repositories.drafts.save({
        appointmentId: visit.id,
        answers: { goals: ["sleep"] },
        screenId: "goals",
        revision: 1,
        savedAt: at10(day),
      });
      all.push(visit);
    }
    return all;
  });
  const drafts = () =>
    unitOfWork.run(async ({ drafts: repository }) => {
      const found = [];
      for (const { id } of visits) found.push((await repository.find(id)) !== null);
      return found;
    });
  await purge(at10("2026-01-12", -1));
  expect(await drafts()).toEqual([true, true, true, true]);
  await purge(at10("2026-01-12", 5));
  expect(await drafts()).toEqual([false, false, false, false]);
});

describe("cadastro", () => {
  test("quem nunca foi atendido some 12 meses depois da última consulta, com a chave de busca junto", async () => {
    const { unitOfWork, professionalId } = await database.createPractice();
    const visit = await unitOfWork.run(async (repositories) => {
      const first = await visitWithIntake(repositories, "2024-06-03", "cancelled");
      const last = appointment(first.patientId, { day: "2025-01-06", start: 600, end: 660 });
      await repositories.appointments.add(last, by("2025-01-06"));
      await repositories.appointments.setStatus(last.id, "no_show", by("2025-01-06"));
      await repositories.notices.enqueue([notice(last.id)]);
      return first;
    });
    const find = () => unitOfWork.run(({ patients }) => patients.find(visit.patientId));

    await purge(at10("2026-01-06", -1));
    expect(await find()).toMatchObject({ name: "Ana Prado" });
    await purge(at10("2026-01-06", 1));
    expect(await find()).toBeNull();
    const [row] = await database.owner`select name, phone, key from patients where professional_id = ${professionalId}`;
    expect(row).toEqual({ name: "Cadastro apagado", phone: null, key: `erased:${visit.patientId}` });
    expect(await unitOfWork.run(({ patients }) => patients.search("", { day: "2026-01-06", start: 0 }))).toEqual([]);
    // Se a pessoa voltar, é cadastro novo.
    const again = patient();
    expect((await unitOfWork.run(({ patients }) => patients.findOrAdd(again))).id).toBe(again.id);
  });

  test.each(["atendida", "confirmada", "medida", "anotação"])("com %s, o cadastro fica", async (reason) => {
    const { unitOfWork } = await database.createPractice();
    const { patientId } = await unitOfWork.run(async (repositories) => {
      const status = reason === "atendida" ? "completed" : reason === "confirmada" ? "confirmed" : "no_show";
      const visit = await visitWithIntake(repositories, "2024-01-08", status);
      if (reason === "medida") {
        const measure = { id: uuid(), measureId: "weight", day: "2024-02-01", value: 70, method: null };
        await repositories.measurements.add([{ ...measure, patientId: visit.patientId }], uuid());
      }
      if (reason === "anotação") {
        await repositories.notes.save({ appointmentId: visit.id, text: "x", revision: 1, savedAt: at10("2024-01-08") });
      }
      return visit;
    });
    await purge(at10("2026-01-06"));
    expect(await unitOfWork.run(({ patients }) => patients.find(patientId))).not.toBeNull();
  });

  test("prontuário só entra na lista 20 anos depois do último registro, e nunca é apagado", async () => {
    const { unitOfWork } = await database.createPractice();
    const visit = await unitOfWork.run((repositories) => visitWithIntake(repositories, "2006-01-05", "completed"));

    expect((await purge(at10("2026-01-04"))).pastRetention).not.toContain(visit.patientId);
    expect((await purge(at10("2026-01-06"))).pastRetention).toContain(visit.patientId);
    expect(await unitOfWork.run((all) => kept(all, visit))).toMatchObject({ intake: true, consent: true });
    expect(await unitOfWork.run(({ patients }) => patients.find(visit.patientId))).not.toBeNull();

    // Registro novo recomeça a conta.
    const measure = { id: uuid(), measureId: "weight", day: "2016-01-05", value: 70, method: null };
    await unitOfWork.run(({ measurements }) => measurements.add([{ ...measure, patientId: visit.patientId }], uuid()));
    expect((await purge(at10("2026-01-06"))).pastRetention).not.toContain(visit.patientId);
  });
});

describe("o que não é prontuário", () => {
  const count = async (table: string, professionalId: string) => {
    const [row] = await database.owner`
      select count(*)::int as total from ${database.owner(table)} where professional_id = ${professionalId}`;
    return row!.total as number;
  };

  test("link sai 30 dias depois de vencer ou de ser cancelado, e leva o aparelho liberado por ele", async () => {
    const { unitOfWork, professionalId } = await database.createPractice();
    await unitOfWork.run(async (repositories) => {
      const { id } = await visitWithIntake(repositories, "2026-01-05", "completed");
      const dates = { createdAt: at10("2026-01-01"), expiresAt: at10("2026-01-12") };
      const expiring = link(id, dates);
      const revoked = link(id, { ...dates, expiresAt: at10("2026-12-01") });
      await repositories.tokens.add(expiring);
      await repositories.tokens.add(
        link(id, { ...dates, use: "unlock", linkHash: expiring.hash, expiresAt: at10("2026-12-01") }),
      );
      await repositories.tokens.add(revoked);
      await repositories.tokens.revoke([revoked.hash], at10("2026-01-20"));
    });
    await purge(at10("2026-02-11", -1));
    expect(await count("access_tokens", professionalId)).toBe(3);
    await purge(at10("2026-02-11", 1));
    expect(await count("access_tokens", professionalId)).toBe(1);
    await purge(at10("2026-02-19", 1));
    expect(await count("access_tokens", professionalId)).toBe(0);
  });

  test("sessão sai 90 dias depois do fim: encerrada, vencida ou parada", async () => {
    const { unitOfWork, professionalId } = await database.createPractice();
    await unitOfWork.run(async ({ sessions }) => {
      const day = { startedAt: at10("2026-01-05"), expiresAt: at10("2026-01-05", 720) };
      const ended = staffSession(day);
      await sessions.add(ended);
      await sessions.end(ended.id, at10("2026-01-05", 10));
      await sessions.add(staffSession({ ...day, idleUntil: at10("2026-01-05", 30) }));
      await sessions.add(staffSession(day));
    });
    for (const [minutes, left] of [
      [9, 3],
      [11, 2],
      [31, 1],
      [721, 0],
    ] as const) {
      await purge(at10("2026-04-05", minutes));
      expect(await count("staff_sessions", professionalId)).toBe(left);
    }
  });

  test("aviso resolvido sai em 90 dias; o que ainda espera, não", async () => {
    const { unitOfWork, professionalId } = await database.createPractice();
    await unitOfWork.run(async (repositories) => {
      const { id } = await visitWithIntake(repositories, "2026-01-05", "completed");
      const [sent, waiting] = [notice(id), notice(id)];
      await repositories.notices.enqueue([sent, waiting]);
      await repositories.notices.setStatus(sent.id, "sent", at10("2026-01-05"));
    });
    await purge(at10("2026-04-05", -1));
    expect(await count("outbox", professionalId)).toBe(2);
    await purge(at10("2026-04-05", 1));
    expect(await count("outbox", professionalId)).toBe(1);
  });

  test("contador de tentativas sai 24 h depois da janela", async () => {
    const key = Buffer.from(digest(), "hex");
    await database.owner`insert into rate_limits values (${key}, 5, ${at10("2026-01-05")})`;
    const left = async () => (await database.owner`select from rate_limits where key = ${key}`).length;
    await purge(at10("2026-01-06", -1));
    expect(await left()).toBe(1);
    await purge(at10("2026-01-06", 1));
    expect(await left()).toBe(0);
  });
});
