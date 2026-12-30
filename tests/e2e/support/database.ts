import postgres from "postgres";
import { practiceSettings } from "@/fixtures/practice";
import { createUnitOfWork, ensureProfessional, openDatabase } from "@/infrastructure/postgres";
import { migrateDatabase } from "@/infrastructure/postgres/migrate";
import { createCipher } from "@/infrastructure/security/cipher";
import { readKeys } from "@/infrastructure/security/keyring";

const SERVER = process.env.E2E_DATABASE_URL ?? "postgres://agenda_peso:agenda_peso@127.0.0.1:5433/postgres";
const APPLICATION_ROLE = "agenda_peso_app";
const MODEL = "ap_e2e";

/** Chaves de mentira. Só abrem o que os testes escrevem. */
export const SECRETS = {
  ENCRYPTION_KEYS: `e2e:${"1a".repeat(32)}`,
  LOOKUP_KEY: "2b".repeat(32),
  SCHEDULER_SECRET: "3c".repeat(32),
  /** Só serve enquanto ninguém criou a senha. */
  SETUP_CODE: "4d".repeat(16),
};
export const keys = readKeys(SECRETS);

/** Das 8h às 12h e das 13h às 18h. Terça e quinta, até as 20h. */
export const SETTINGS = practiceSettings({ start: 12 * 60, end: 13 * 60 });

const ownerUrl = (name: string) => Object.assign(new URL(SERVER), { pathname: name }).href;
export const applicationUrl = (name: string) =>
  Object.assign(new URL(SERVER), { pathname: name, username: APPLICATION_ROLE, password: APPLICATION_ROLE }).href;

async function replaceDatabase(name: string, model?: string) {
  const admin = postgres(SERVER, { max: 1, onnotice: () => {} });
  try {
    await admin`drop database if exists ${admin(name)} with (force)`;
    await (model
      ? admin`create database ${admin(name)} template ${admin(model)}`
      : admin`create database ${admin(name)}`);
  } finally {
    await admin.end();
  }
}

/** O banco em dia e com a conta criada, uma vez por rodada. Os outros são cópias dele. */
export async function createModelDatabase() {
  await replaceDatabase(MODEL);
  await migrateDatabase(ownerUrl(MODEL), APPLICATION_ROLE);
  const db = openDatabase(ownerUrl(MODEL), { max: 1 });
  try {
    const { id: professionalId } = await ensureProfessional(db);
    const unitOfWork = createUnitOfWork(db, { professionalId, cipher: createCipher(keys.keyring) });
    await unitOfWork.run(({ settings }) => settings.save(SETTINGS));
  } finally {
    await db.$client.end();
  }
}

export async function copyDatabase(name: string) {
  await replaceDatabase(name, MODEL);
  const owner = postgres(ownerUrl(name), { max: 1, onnotice: () => {} });

  return {
    /** O consultório volta ao primeiro dia: sem paciente nenhum, e com uma senha só. */
    async empty(passwordHash: string) {
      await owner.begin(async (sql) => {
        const tables = await sql<{ name: string }[]>`
          select tablename as name from pg_tables
          where schemaname = 'public' and tablename not in ('professionals', 'settings', 'services', 'working_hours')`;
        // O histórico se recusa a ser apagado, até pelo dono. Aqui ele é de mentira, e a recusa volta logo depois.
        const isProtected = ["audit_log", "intake_versions"];
        for (const table of isProtected) await sql`alter table ${sql(table)} disable trigger user`;
        await sql`truncate ${sql(tables.map((table) => table.name))}`;
        for (const table of isProtected) await sql`alter table ${sql(table)} enable trigger user`;
        await sql`
          update professionals set password_hash = ${passwordHash}, totp_secret = null, totp_key_id = null,
            pending_totp_secret = null, pending_totp_key_id = null, last_totp_step = null, devices_valid_from = '2000-01-01'`;
      });
    },
    /** Como a instalação nasce: ninguém criou a senha ainda. */
    forgetPassword: () => owner`update professionals set password_hash = null`,
    close: () => owner.end(),
  };
}
