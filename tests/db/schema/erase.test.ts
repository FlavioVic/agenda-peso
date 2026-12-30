import { describe, expect, test } from "vitest";
import { slotAt } from "@/domain/scheduling/time";
import type { Slot } from "@/domain/scheduling/types";
import { erasePatient, openDatabase, purgeExpired } from "@/infrastructure/postgres";
import { book, digest, link, notice, patient, uuid } from "../../unit/memory/contract/samples";
import { type Practice, prepareTestDatabase } from "../repositories/database";

const database = prepareTestDatabase();
const DAY = 86_400_000;
const NOW = Date.now();
const daysAway = (days: number): Slot => ({ day: slotAt(new Date(NOW + days * DAY).toISOString()).day, start: 600 });
const by = { by: "professional" as const, at: new Date(NOW).toISOString() };
const YEAR = 365.25;

async function erase(patientId: string, reason: "request" | "legal_order" = "request") {
  const owner = openDatabase(database.ownerUrl, { max: 1 });
  try {
    return await erasePatient(owner, patientId, reason);
  } finally {
    await owner.$client.end();
  }
}

/** Uma linha em cada tabela que fala deste paciente. */
async function bookWithEverything({ unitOfWork }: Practice, days: number, owner = patient()) {
  return unitOfWork.run(async (repositories) => {
    const visit = await book(repositories, { ...daysAway(days), end: 660 }, owner);
    const appointmentId = visit.id;
    await repositories.tokens.add(link(appointmentId));
    await repositories.notices.enqueue([notice(appointmentId)]);
    await repositories.consents.add({
      appointmentId,
      version: "2026-12-24",
      textHash: digest(),
      mode: "online",
      acceptedAt: by.at,
    });
    const answers = { goals: ["energy"] };
    await repositories.intakes.append({
      appointmentId,
      version: 1,
      answers,
      consentVersion: "2026-12-24",
      submittedAt: by.at,
    });
    await repositories.drafts.save({ appointmentId, answers, screenId: "goals", revision: 1, savedAt: by.at });
    return visit;
  });
}

const audit = ({ professionalId }: Practice) =>
  database.owner`select actor, action, subject_id, outcome, request_id from audit_log
                  where professional_id = ${professionalId} order by insertion_order`;

/** Quantas linhas sobraram em cada tabela que guarda algo da pessoa. */
async function leftovers({ professionalId }: Practice) {
  const tables = [
    "intakes",
    "intake_versions",
    "intake_drafts",
    "consents",
    "notes",
    "agreements",
    "measurements",
    "access_tokens",
    "outbox",
  ];
  const counts = await Promise.all(
    tables.map(async (table) => {
      const [row] = await database.owner`
        select count(*)::int as total from ${database.owner(table)} where professional_id = ${professionalId}`;
      return [table, row!.total as number] as const;
    }),
  );
  return counts.filter(([, total]) => total > 0).map(([table]) => table);
}

test("quem nunca foi atendido é apagado inteiro, a hora fica livre e a trilha ganha uma linha", async () => {
  const practice = await database.createPractice();
  const { id, patientId, day } = await bookWithEverything(practice, 10);

  expect(await erase(patientId)).toBe("erased");

  expect(await leftovers(practice)).toEqual([]);
  const [row] = await database.owner`select name, phone, key, erased_at from patients where id = ${patientId}`;
  expect(row).toMatchObject({ name: "Cadastro apagado", phone: null, key: `erased:${patientId}` });
  const { unitOfWork } = practice;
  expect(await unitOfWork.run(({ patients }) => patients.find(patientId))).toBeNull();
  expect(await unitOfWork.run(({ appointments }) => appointments.find(id))).toMatchObject({
    status: "cancelled",
    cancelledBy: "professional",
    patient: { name: "Cadastro apagado", phone: "" },
  });
  await unitOfWork.run((repositories) => book(repositories, { day }));
  expect(await audit(practice)).toEqual([
    {
      actor: "system",
      action: "patient_erased",
      subject_id: patientId,
      outcome: "ok",
      request_id: "erase-patient:request",
    },
  ]);
  expect(await erase(patientId)).toBe("not_found");
});

describe("prontuário com menos de 20 anos", () => {
  test.each(["consulta atendida", "anotação", "combinado", "medida"])(
    "%s: recusa, não apaga nada e registra a recusa",
    async (record) => {
      const practice = await database.createPractice();
      const visit = await bookWithEverything(practice, -19 * YEAR);
      await practice.unitOfWork.run(async ({ appointments, notes, agreements, measurements }) => {
        const status = record === "consulta atendida" ? "completed" : "no_show";
        await appointments.setStatus(visit.id, status, by);
        const savedAt = new Date(NOW - 19 * YEAR * DAY).toISOString();
        const written = { appointmentId: visit.id, text: "x", revision: 1, savedAt };
        if (record === "anotação") await notes.save(written);
        if (record === "combinado") await agreements.save(written);
        const measure = { id: uuid(), patientId: visit.patientId, measureId: "weight", value: 70, method: null };
        if (record === "medida") await measurements.add([{ ...measure, day: visit.day }], uuid());
      });

      expect(await erase(visit.patientId)).toBe("kept_record");
      expect(await leftovers(practice)).toEqual(expect.arrayContaining(["intakes", "intake_versions", "consents"]));
      expect(await audit(practice)).toMatchObject([{ action: "patient_erased", outcome: "denied" }]);

      expect(await erase(visit.patientId, "legal_order")).toBe("erased");
      expect(await leftovers(practice)).toEqual([]);
      expect(await audit(practice)).toMatchObject([{ outcome: "denied" }, { outcome: "ok" }]);
    },
  );

  test("passados 20 anos do último registro, o pedido vale", async () => {
    const practice = await database.createPractice();
    const { id, patientId } = await bookWithEverything(practice, -20.1 * YEAR);
    await practice.unitOfWork.run(({ appointments }) => appointments.setStatus(id, "completed", by));
    expect(await erase(patientId)).toBe("erased");
  });
});

test("consulta que passou sem Veio nem Faltou pode ter acontecido: na dúvida, fica", async () => {
  const practice = await database.createPractice();
  const { id, patientId } = await bookWithEverything(practice, -2);
  expect(await erase(patientId)).toBe("unresolved_visit");
  await practice.unitOfWork.run(({ appointments }) => appointments.setStatus(id, "no_show", by));
  expect(await erase(patientId)).toBe("erased");
});

test("apagar um não mexe no outro, e motivo inventado é recusado", async () => {
  const practice = await database.createPractice();
  const [ana, lia] = [
    await bookWithEverything(practice, 5),
    await bookWithEverything(practice, 6, patient("Lia Prado")),
  ];
  await expect(erase(ana.patientId, "porque sim" as never)).rejects.toThrow();
  expect(await erase(ana.patientId)).toBe("erased");
  const { unitOfWork } = practice;
  expect(await unitOfWork.run(({ patients }) => patients.find(lia.patientId))).toMatchObject({ name: "Lia Prado" });
  expect(await unitOfWork.run(({ intakes }) => intakes.ofPatient(lia.patientId))).toHaveLength(1);
});

test("a aplicação só apaga quem não tem prontuário, e a ordem da Justiça é do dono", async () => {
  const practice = await database.createPractice();
  const { patientId } = await bookWithEverything(practice, 10);
  const kept = await bookWithEverything(practice, -3, patient("Lia Prado"));
  await practice.unitOfWork.run(({ appointments }) => appointments.setStatus(kept.id, "completed", by));
  const { unitOfWork } = practice;
  expect(await unitOfWork.run(({ patients }) => patients.erase(kept.patientId))).toBe("kept_record");
  expect(await unitOfWork.run(({ patients }) => patients.find(kept.patientId))).not.toBeNull();
  await expect(database.application.$client`select erase_checked(${patientId}, true)`).rejects.toMatchObject({
    code: "42501",
  });
  await expect(database.application.$client`select erase_patient(${patientId}, 'legal_order')`).rejects.toMatchObject({
    code: "42501",
  });
  // A limpeza diária, essa sim, a aplicação roda.
  expect(await purgeExpired(database.application, new Date(NOW).toISOString())).toMatchObject({ patients: 0 });
});
