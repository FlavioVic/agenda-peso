/**
 * Manda os e-mails ao nutricionista que já venceram e termina. Feito para o agendador do servidor chamar a cada
 * minuto: npx tsx --env-file-if-exists=.env scripts/dispatch-outbox.ts
 * Sai com 1 se algum e-mail não saiu, para o agendador reclamar. Só e-mail: as mensagens aos pacientes e os resumos da IA
 * saem por `POST /api/avisos/despachar`, que faz tudo.
 */
import { dispatchOutbox } from "@/application/notices";
import { paths } from "@/features/shell/paths";
import { createMailer } from "@/infrastructure/mail";
import { createUnitOfWork, findProfessionalId, openDatabase } from "@/infrastructure/postgres";
import { createCipher } from "@/infrastructure/security/cipher";
import { parseKeyring } from "@/infrastructure/security/keyring";
import { requireEnvironment } from "./environment";

const site = requireEnvironment("APP_URL");
const cipher = createCipher(parseKeyring(requireEnvironment("ENCRYPTION_KEYS")));
const { SMTP_URL, MAIL_FROM, MAIL_TO } = process.env;
const mailer = createMailer({ SMTP_URL, MAIL_FROM, MAIL_TO });
const db = openDatabase(requireEnvironment("DATABASE_URL"), { max: 1 });

try {
  const professionalId = await findProfessionalId(db);
  if (!professionalId) throw new Error("O banco ainda não tem conta. Rode npm run db:seed.");
  const totals = await dispatchOutbox(
    {
      unitOfWork: createUnitOfWork(db, { professionalId, cipher }),
      clock: { now: () => new Date().toISOString() },
      mailer,
      links: { staffVisit: (id) => new URL(paths.visit(id), site).href },
    },
    // O erro inteiro do servidor de e-mail repete o endereço de quem recebe.
    (error) => console.error(`E-mail não saiu: ${error instanceof Error && "code" in error ? error.code : "erro"}`),
  );
  console.log(`Enviados: ${totals.sent}. Para tentar de novo: ${totals.postponed}. Sem jeito: ${totals.failed}.`);
  if (totals.postponed + totals.failed > 0) process.exitCode = 1;
} finally {
  await db.$client.end();
}
