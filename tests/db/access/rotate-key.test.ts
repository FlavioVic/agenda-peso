import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { UnitOfWork } from "@/application/ports";
import { addDays } from "@/domain/scheduling/time";
import { createUnitOfWork } from "@/infrastructure/postgres";
import { createCipher } from "@/infrastructure/security/cipher";
import { parseKeyring } from "@/infrastructure/security/keyring";
import { book, patient } from "../../unit/memory/contract/samples";
import { prepareTestDatabase } from "../repositories/database";
import { runScript } from "./scripts";

// A mesma chave que o banco de teste usa para fechar.
const OLD = `teste-1:${"1a".repeat(32)}`;
const NEW = `teste-9:${"9c".repeat(32)}`;
const TOTP = "JBSWY3DPEHPK3PXP";
const database = prepareTestDatabase();
const rotate = (keys: string) =>
  runScript("rotate-key", { env: { DATABASE_OWNER_URL: database.ownerUrl, ENCRYPTION_KEYS: keys } });

describe("troca de chave", { timeout: 120_000 }, () => {
  let practice: { professionalId: string; unitOfWork: UnitOfWork };
  let appointmentId: string;
  let patientId: string;

  beforeAll(async () => {
    practice = await database.createPractice();
    await practice.unitOfWork.run(async (repositories) => {
      const person = patient();
      const visit = await book(repositories, {}, person);
      appointmentId = visit.id;
      patientId = visit.patientId;
      await repositories.account.update({ totpSecret: TOTP, pendingTotpSecret: `${TOTP}AA` });
      await repositories.notes.save({
        appointmentId,
        text: "anotação 1",
        revision: 1,
        savedAt: "2027-03-15T12:00:00.000Z",
      });
      await repositories.measurements.add(
        Array.from({ length: 1000 }, (_, index) => ({
          id: randomUUID(),
          patientId,
          measureId: "weight",
          day: addDays("2020-01-01", index),
          value: 50 + index / 10,
          method: null,
        })),
        randomUUID(),
      );
    });
  });

  it("chave de 31 bytes não começa nada: sai com 1, sem mostrar a chave", async () => {
    const short = "9c".repeat(31);
    const { code, output } = await rotate(`teste-9:${short},${OLD}`);
    expect(code).toBe(1);
    expect(output).toContain("ENCRYPTION_KEYS");
    expect(output).not.toMatch(/9c9c|1a1a/);
  });

  it("sem a chave antiga no chaveiro, para e não estraga nada", async () => {
    const { code, output } = await rotate(NEW);
    expect(code).toBe(1);
    expect(output).toContain("teste-1");
    const { text } = (await practice.unitOfWork.run(({ notes }) => notes.find(appointmentId)))!;
    expect(text).toBe("anotação 1");
  });

  it("recifra mais de 1.000 registros, e a chave antiga pode sair", async () => {
    const { code, output } = await rotate(`${NEW},${OLD}`);
    expect(code).toBe(0);
    expect(output).toContain("1003");
    expect(output).not.toMatch(/9c9c|1a1a|anotação/);

    const newest = createUnitOfWork(database.application, {
      professionalId: practice.professionalId,
      cipher: createCipher(parseKeyring(NEW)),
    });
    const { note, values, account } = await newest.run(async (repositories) => ({
      note: await repositories.notes.find(appointmentId),
      values: (await repositories.measurements.ofPatient(patientId)).map(({ value }) => value),
      account: await repositories.account.read(),
    }));
    expect(note?.text).toBe("anotação 1");
    expect(values.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 1000 }, (_, index) => 50 + index / 10));
    expect(account).toMatchObject({ totpSecret: TOTP, pendingTotpSecret: `${TOTP}AA` });
  });

  it("rodar de novo não encontra nada", async () => {
    const { code, output } = await rotate(`${NEW},${OLD}`);
    expect([code, output.includes("Nada")]).toEqual([0, true]);
  });
});
