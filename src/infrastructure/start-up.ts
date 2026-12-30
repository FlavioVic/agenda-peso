import { EnvironmentError, readEnvironment } from "./env";
import { codeOf, log } from "./log";
import { createUnitOfWork, findProfessionalId, openDatabase } from "./postgres";
import { createCipher } from "./security/cipher";

/** O texto do aceite sai com estes campos dentro. Vazio, a pessoa autorizaria sabe-se lá quem. */
const RESPONSIBLE = {
  professionalName: "PROFESSIONAL_NAME",
  professionalCrn: "PROFESSIONAL_CRN",
  privacyContact: "PRIVACY_CONTACT",
} as const;

/** Lança `EnvironmentError` com tudo o que falta para atender alguém de verdade. */
export async function checkInstallation(env: Record<string, string | undefined>): Promise<void> {
  const environment = readEnvironment(env);
  if (!environment.isProduction) return;
  if (environment.isSecure && !environment.trustsProxy) {
    // Sem o endereço de cada um, todos dividem o mesmo contador, e uma pessoa trancaria as outras.
    log({ level: "warn", route: "start", code: "TRUSTED_PROXY_off" });
  }
  const db = openDatabase(environment.databaseUrl, { max: 1 });
  try {
    const professionalId = await findProfessionalId(db).catch((error: unknown) => {
      throw new EnvironmentError([`O banco não respondeu como devia (${codeOf(error)}). Rode npm run db:migrate.`]);
    });
    if (!professionalId) throw new EnvironmentError(["O banco ainda não tem conta. Rode npm run db:seed."]);
    // Com o código de instalação, quem diz quem atende é a primeira entrada, e até lá ninguém marca.
    if (environment.setupCode) return;
    const cipher = createCipher(environment.keys.keyring);
    const { practice } = await createUnitOfWork(db, { professionalId, cipher }).run(({ settings }) => settings.read());
    const missing = Object.entries(RESPONSIBLE).filter(([field]) => !practice[field as keyof typeof RESPONSIBLE]);
    if (missing.length > 0) {
      throw new EnvironmentError(missing.map(([, name]) => `Falta ${name}. Defina e rode npm run db:seed.`));
    }
  } finally {
    await db.$client.end();
  }
}

/** Servidor que sobe pela metade engana quem olha: ou está pronto, ou sai com código 1. */
export async function startUp(): Promise<void> {
  try {
    // Na hospedagem quem confere o banco é o `install.ts`, antes de a versão subir. Aqui a primeira visita está esperando.
    if (process.env["VERCEL"] === "1") return void readEnvironment(process.env);
    await checkInstallation(process.env);
  } catch (error) {
    console.error(error instanceof EnvironmentError ? error.message : `O servidor não subiu (${codeOf(error)}).`);
    process.exit(1);
  }
}
