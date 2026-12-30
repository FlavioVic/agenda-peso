import { inspect } from "node:util";
import { describe, expect, test } from "vitest";
import { at, auditEntry, book, change, DAY, digest, link, patient, uuid } from "../../unit/memory/contract/samples";
import { prepareTestDatabase } from "./database";
import { dumpDatabase, waysToWrite } from "./dump";

const database = prepareTestDatabase();

const SECRETS = {
  answer: "acordo de madrugada e belisco queijo",
  summary: "dorme mal e pula o café da manhã",
  draft: "tomo losartana escondido da minha mãe",
  note: "relatou tontura ao levantar da cama",
  agreement: "trocar o vinho por água com gás",
  measure: "71.4375",
  method: "adipômetro de sete dobras",
  totp: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
  pendingTotp: "KRSXG5CTMVRXEZLUKRSXG5CTMVRXEZLU",
};

test("quem leva uma cópia do banco não lê resposta, rascunho, anotação, medida nem segredo", async () => {
  const { unitOfWork } = await database.createPractice();
  const token = digest();
  await unitOfWork.run(async (repositories) => {
    const { id: appointmentId, patientId } = await book(repositories, {}, patient("Nome Que Fica Legível"));
    const consentVersion = "2026-12-24";
    const answers = { message: SECRETS.answer };
    await repositories.intakes.append({ appointmentId, version: 1, answers, consentVersion, submittedAt: at("09:00") });
    const summary = { overview: SECRETS.summary, points: [], questions: [] };
    await repositories.intakes.addSummary({ appointmentId, version: 1, summary, createdAt: at("09:00") });
    const draft = { appointmentId, answers: { message: SECRETS.draft }, screenId: "message" as const };
    await repositories.drafts.save({ ...draft, revision: 1, savedAt: at("09:00") });
    await repositories.notes.save({ appointmentId, text: SECRETS.note, revision: 1, savedAt: at("09:00") });
    await repositories.agreements.save({
      appointmentId,
      text: SECRETS.agreement,
      revision: 1,
      savedAt: at("09:00"),
    });
    const figure = { value: Number(SECRETS.measure), method: SECRETS.method };
    await repositories.measurements.add([{ id: uuid(), patientId, measureId: "fat", day: DAY, ...figure }], uuid());
    await repositories.account.update({ totpSecret: SECRETS.totp, pendingTotpSecret: SECRETS.pendingTotp });
    await repositories.tokens.add(link(appointmentId, { hash: token }));
  });

  const dump = dumpDatabase(database.ownerUrl).toLowerCase();

  // Nome fica legível de propósito, e o README diz isso. Serve de prova de que a busca sabe achar.
  expect(dump).toContain("nome que fica legível");
  expect(dump).toContain(token);
  for (const [name, secret] of Object.entries(SECRETS)) {
    const found = waysToWrite(secret).filter((form) => dump.includes(form.toLowerCase()));
    expect([name, found]).toEqual([name, []]);
  }
});

test("texto cifrado levado para outra linha não abre", async () => {
  const { unitOfWork } = await database.createPractice();
  const [first, second] = await unitOfWork.run(async (repositories) => {
    const visits = [await book(repositories), await book(repositories, { start: 700, end: 760 })];
    for (const { id } of visits) {
      await repositories.notes.save({ appointmentId: id, text: `nota de ${id}`, revision: 1, savedAt: at("09:00") });
    }
    return visits.map(({ id }) => id);
  });
  await database.owner`update notes set sealed = (select sealed from notes where appointment_id = ${first!})
                        where appointment_id = ${second!}`;
  expect((await unitOfWork.run(({ notes }) => notes.find(first!)))?.text).toBe(`nota de ${first}`);
  await expect(unitOfWork.run(({ notes }) => notes.find(second!))).rejects.toThrow();
});

describe("erro do banco", () => {
  /** Tudo o que um registro de servidor poderia imprimir a partir do erro. */
  const printed = (error: unknown) => inspect(error, { depth: 10, showHidden: true }) + String((error as Error).stack);

  test("não leva nome, telefone nem chave de busca para o log", async () => {
    const { unitOfWork } = await database.createPractice();
    const ana = patient("Ana Secreta", "11900000077");
    const attempts = [
      // Mesmo id, outra chave: a chave primária recusa, e o Postgres devolve a linha inteira no `detail`.
      () =>
        unitOfWork.run(async ({ patients }) => {
          await patients.findOrAdd(ana);
          await patients.findOrAdd({ ...ana, key: "11900000077:outra secreta" });
        }),
      () => unitOfWork.run(({ patients }) => patients.findOrAdd({ ...ana, id: uuid(), phone: "secreta" })),
      () => unitOfWork.run(({ patients }) => patients.findOrAdd({ ...ana, id: "não é uuid" })),
      () => unitOfWork.run(({ appointments }) => appointments.setStatus("não é uuid", "cancelled", change("09:00"))),
    ];
    for (const attempt of attempts) {
      const error = await attempt().then(
        () => null,
        (reason: unknown) => reason,
      );
      expect(error).toMatchObject({ name: "DatabaseError", code: expect.stringMatching(/^(23505|23514|22P02)$/) });
      expect(printed(error)).not.toMatch(/secreta|11900000077/i);
    }
  });

  test("com o banco fora do ar também não", async () => {
    const { createUnitOfWork, openDatabase } = await import("@/infrastructure/postgres");
    const { cipher } = await import("./database");
    const nowhere = openDatabase("postgres://ninguem:senha-secreta@127.0.0.1:1/nada", { max: 1 });
    const unitOfWork = createUnitOfWork(nowhere, { professionalId: uuid(), cipher });
    const error = await unitOfWork
      .run(({ patients }) => patients.findOrAdd(patient("Ana Secreta", "11900000077")))
      .catch((reason: unknown) => reason);
    expect(error).toMatchObject({ code: "ECONNREFUSED" });
    expect(printed(error)).not.toMatch(/secreta|11900000077/i);
  });
});

test("sem a linha na trilha, o dado não sai: a gravação que falha derruba a leitura", async () => {
  const { unitOfWork } = await database.createPractice();
  const { id } = await unitOfWork.run((repositories) => book(repositories));
  const read = unitOfWork.run(async ({ appointments, audit }) => {
    await audit.append(auditEntry({ requestId: null as never }));
    return appointments.find(id);
  });
  await expect(read).rejects.toMatchObject({ code: "23502" });
});
