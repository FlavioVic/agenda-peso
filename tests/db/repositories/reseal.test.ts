import { expect, test } from "vitest";
import { addDays } from "@/domain/scheduling/time";
import { createUnitOfWork, openDatabase, resealBatch } from "@/infrastructure/postgres";
import { at, book, DAY, uuid } from "../../unit/memory/contract/samples";
import { newestCipher, renewedCipher, prepareTestDatabase } from "./database";

const database = prepareTestDatabase();

test("troca a chave de tudo o que é cifrado, aos poucos, e a antiga pode sair", async () => {
  const { unitOfWork, professionalId } = await database.createPractice();
  const { appointmentId, patientId } = await unitOfWork.run(async (repositories) => {
    const { id: appointmentId, patientId } = await book(repositories);
    const common = { appointmentId, savedAt: at("09:00") };
    for (const version of [1, 2, 3]) {
      const answers = { message: `versão ${version}` };
      await repositories.intakes.append({
        appointmentId,
        version,
        answers,
        consentVersion: "2026-12-24",
        submittedAt: at("09:00"),
      });
      await repositories.notes.save({ ...common, text: `nota ${version}`, revision: version });
    }
    await repositories.agreements.save({ ...common, text: "combinado", revision: 1 });
    const summary = { overview: "resumo", points: [], questions: [] };
    await repositories.intakes.addSummary({ appointmentId, version: 3, summary, createdAt: at("09:00") });
    const answers = { message: "rascunho" };
    await repositories.drafts.save({ ...common, answers, screenId: "message", revision: 1 });
    const weigh = (index: number) => {
      const day = addDays(DAY, -index);
      return { id: uuid(), patientId, measureId: "weight", day, value: 70 + index, method: null };
    };
    await repositories.measurements.add(
      Array.from({ length: 20 }, (_, index) => weigh(index)),
      uuid(),
    );
    await repositories.account.update({ totpSecret: "ligado", pendingTotpSecret: "pendente" });
    return { appointmentId, patientId };
  });
  const readAll = (uow: typeof unitOfWork) =>
    uow.run(async (repositories) => ({
      intakes: await repositories.intakes.ofAppointment(appointmentId),
      summary: await repositories.intakes.summaryOf(appointmentId, 3),
      draft: await repositories.drafts.find(appointmentId),
      note: await repositories.notes.find(appointmentId),
      agreement: await repositories.agreements.find(appointmentId),
      measurements: await repositories.measurements.ofPatient(patientId),
      account: await repositories.account.read(),
    }));
  const before = await readAll(unitOfWork);

  const owner = openDatabase(database.ownerUrl, { max: 1 });
  const batches: number[] = [];
  do batches.push(await resealBatch(owner, renewedCipher, "teste-2", 10));
  while (batches.at(-1)! > 0);
  await owner.$client.end();

  // 3 versões, 1 resumo, 1 rascunho, 1 anotação, 1 combinado, 20 medidas e 2 segredos.
  expect(batches).toEqual([10, 10, 9, 0]);
  // Quem só tem a chave nova lê tudo igual.
  const onlyNew = createUnitOfWork(database.application, { professionalId, cipher: newestCipher });
  expect(await readAll(onlyNew)).toEqual(before);
  await expect(readAll(unitOfWork)).rejects.toThrow();
});
