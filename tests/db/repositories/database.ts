import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll } from "vitest";
import type { UnitOfWork } from "@/application/ports";
import { initialSettings } from "@/application/shared/initial-settings";
import { createUnitOfWork, type Database, openDatabase } from "@/infrastructure/postgres";
import type { DatabaseOptions } from "@/infrastructure/postgres/client";
import { migrateDatabase } from "@/infrastructure/postgres/migrate";
import { createCipher } from "@/infrastructure/security/cipher";
import { parseKeyring } from "@/infrastructure/security/keyring";

export const APPLICATION_ROLE = "agenda_peso_app";

/** `teste-1` é a chave de quase todo teste. A outra só entra na troca de chave. */
const OLD_KEY = `teste-1:${"1a".repeat(32)}`;
const NEW_KEY = `teste-2:${"2b".repeat(32)}`;
export const cipher = createCipher(parseKeyring(OLD_KEY));
export const renewedCipher = createCipher(parseKeyring(`${NEW_KEY},${OLD_KEY}`));
export const newestCipher = createCipher(parseKeyring(NEW_KEY));

export interface Practice {
  professionalId: string;
  unitOfWork: UnitOfWork;
}

export interface TestDatabase {
  ownerUrl: string;
  applicationUrl: string;
  /** Com o papel dono. */
  owner: postgres.Sql;
  /** Com o papel da aplicação, como em produção. */
  application: Database;
  /** Mais uma entrada com o papel da aplicação. */
  open(options: DatabaseOptions): Database;
  /** Conta nova, com a configuração inicial. Os testes de um arquivo dividem o banco sem se enxergar. */
  createPractice(db?: Database): Promise<Practice>;
}

/** Um banco novo, migrado e só deste arquivo de teste. Some no fim. */
export function prepareTestDatabase(): TestDatabase {
  const name = `ap_test_${randomUUID().slice(0, 8)}`;
  const url = (credentials: Partial<URL> = {}) =>
    Object.assign(new URL(process.env.TEST_DATABASE_URL!), { pathname: name, ...credentials }).href;
  const ownerUrl = url();
  const applicationUrl = url({ username: APPLICATION_ROLE, password: APPLICATION_ROLE });

  const admin = postgres(process.env.TEST_DATABASE_URL!, { max: 1, onnotice: () => {} });
  const owner = postgres(ownerUrl, { max: 5, onnotice: () => {} });
  const opened: Database[] = [];
  const open = (options: DatabaseOptions) => {
    const db = openDatabase(applicationUrl, options);
    opened.push(db);
    return db;
  };
  const application = open({ max: 60 });

  beforeAll(async () => {
    await admin`create database ${admin(name)}`;
    await migrateDatabase(ownerUrl, APPLICATION_ROLE);
  });

  afterAll(async () => {
    await Promise.all([owner.end(), ...opened.map((db) => db.$client.end())]);
    await admin`drop database if exists ${admin(name)}`;
    await admin.end();
  });

  return {
    ownerUrl,
    applicationUrl,
    owner,
    application,
    open,
    async createPractice(db = application) {
      const [account] = await owner<{ id: string }[]>`insert into professionals default values returning id`;
      const professionalId = account!.id;
      const unitOfWork = createUnitOfWork(db, { professionalId, cipher });
      await unitOfWork.run((repositories) => repositories.settings.save(initialSettings()));
      return { professionalId, unitOfWork };
    },
  };
}
