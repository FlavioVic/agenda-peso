/**
 * Prepara um banco migrado: npm run db:seed
 *
 * Cria a conta e a configuração inicial. Rodar de novo só preenche o que ainda está vazio: nada do que foi ajustado
 * no painel volta atrás. `npm run db:seed -- --demo` põe também o consultório fictício, com a agenda em volta de hoje.
 */
import { parseArgs } from "node:util";
import type { Settings, UnitOfWork } from "@/application/ports";
import { initialSettings } from "@/application/shared/initial-settings";
import { createClinic, DEMO_ACCESS, plantClinic } from "@/fixtures";
import { createUnitOfWork, ensureProfessional } from "@/infrastructure/postgres";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { tokenService } from "@/infrastructure/security/token-service";
import { asOwner, readCipher, refuse } from "./practice";

const { values } = parseArgs({ options: { demo: { type: "boolean", default: false } } });

function practiceFromEnvironment(): Partial<Settings["practice"]> {
  const { PROFESSIONAL_NAME, PROFESSIONAL_CRN, PRIVACY_CONTACT, PRACTICE_CITY } = process.env;
  return {
    professionalName: PROFESSIONAL_NAME ?? "",
    professionalCrn: PROFESSIONAL_CRN ?? "",
    privacyContact: PRIVACY_CONTACT ?? "",
    city: PRACTICE_CITY ?? "",
  };
}

async function fillEmptyPractice(unitOfWork: UnitOfWork) {
  await unitOfWork.run(async ({ settings }) => {
    const { rules, practice } = await settings.read();
    const written = Object.entries(practice).filter(([, value]) => value);
    const filled = { ...practice, ...practiceFromEnvironment(), ...Object.fromEntries(written) };
    await settings.save({ rules, practice: filled });
  });
}

/** Os dados fictícios trazem uma senha pública. Num banco em uso, ela abriria a porta para qualquer um. */
async function plantDemo(unitOfWork: UnitOfWork) {
  const now = new Date().toISOString();
  const clinic = createClinic(now);
  const { isPlanted, isInUse } = await unitOfWork.run(async ({ account, patients }) => ({
    isPlanted: (await patients.find(clinic.patients[0]!.id)) !== null,
    isInUse:
      (await account.read()).passwordHash !== "" || (await patients.search("", { day: now, start: 0 })).length > 0,
  }));
  if (isPlanted) return console.log("Os dados fictícios já estavam aqui.");
  if (isInUse) return refuse("Este banco já tem senha ou paciente. Os dados fictícios só entram em banco novo.");
  await plantClinic({ unitOfWork, tokens: tokenService, passwords: createPasswordHasher() }, clinic);
  console.log(`Consultório fictício pronto.
Painel: senha "${DEMO_ACCESS.staff.password}"
Paciente: /c#${DEMO_ACCESS.patient.token} (final do WhatsApp: ${DEMO_ACCESS.patient.lastFourDigits})`);
}

await asOwner(async (db) => {
  const cipher = readCipher();
  const { id: professionalId, isNew } = await ensureProfessional(db);
  const unitOfWork = createUnitOfWork(db, { professionalId, cipher });
  if (isNew) await unitOfWork.run(({ settings }) => settings.save(initialSettings(practiceFromEnvironment())));
  else await fillEmptyPractice(unitOfWork);
  console.log(isNew ? "Conta criada." : "A conta já existia.");
  if (values.demo) await plantDemo(unitOfWork);
});
