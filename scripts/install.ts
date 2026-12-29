/**
 * Roda antes de cada build na hospedagem: npm run build:hosting
 *
 * Deixa o banco em dia para a versão que vai subir: papel da aplicação, migrações, permissões e a conta. Com `SHOWCASE=1`
 * planta o consultório fictício, se ele ainda não estiver lá. Repetir não estraga nada. Sem banco ligado ao projeto ainda, só avisa.
 */
import { initialSettings } from "@/application/shared/initial-settings";
import { readEnvironment } from "@/infrastructure/env";
import { checkInstallation } from "@/infrastructure/start-up";
import { APPLICATION_ROLE, fromHosting, readApplicationPassword } from "@/infrastructure/hosting";
import { createUnitOfWork, ensureProfessional, openDatabase } from "@/infrastructure/postgres";
import { ensureApplicationRole } from "@/infrastructure/postgres/grants";
import { migrateDatabase } from "@/infrastructure/postgres/migrate";
import { renewShowcase } from "@/infrastructure/postgres/showcase";
import { createCipher } from "@/infrastructure/security/cipher";

async function install(owner: string) {
  // Confere tudo antes de tocar no banco.
  const { keys, showcase } = readEnvironment(process.env);
  const cipher = createCipher(keys.keyring);
  const db = openDatabase(owner, { max: 1, hasTimeLimit: false });
  try {
    await ensureApplicationRole(db, APPLICATION_ROLE, readApplicationPassword(process.env));
    await migrateDatabase(owner, APPLICATION_ROLE);
    const { id: professionalId, isNew } = await ensureProfessional(db);
    if (isNew) {
      const { PROFESSIONAL_NAME, PROFESSIONAL_CRN, PRIVACY_CONTACT, PRACTICE_CITY } = process.env;
      const practice = {
        professionalName: PROFESSIONAL_NAME ?? "",
        professionalCrn: PROFESSIONAL_CRN ?? "",
        privacyContact: PRIVACY_CONTACT ?? "",
        city: PRACTICE_CITY ?? "",
      };
      await createUnitOfWork(db, { professionalId, cipher }).run(({ settings }) =>
        settings.save(initialSettings(practice)),
      );
    }
  } finally {
    await db.$client.end();
  }
  if (showcase) await renewShowcase({ ...showcase, cipher, now: new Date().toISOString(), onlyIfEmpty: true });
  // O servidor da hospedagem não confere o banco ao acordar: o que faltar tem de parar aqui.
  await checkInstallation({ ...process.env, NODE_ENV: "production" });
  console.log(showcase ? "Banco em dia, com o consultório fictício." : "Banco em dia.");
}

const { DATABASE_OWNER_URL: owner } = fromHosting(process.env);
if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
  console.log("Prévia de uma branch: o banco do site não é tocado.");
} else if (!owner) {
  console.log("Ainda não há banco ligado a este projeto. O site só abre depois que houver um.");
} else {
  await install(owner);
}
