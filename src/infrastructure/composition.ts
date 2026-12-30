import type { AccessPolicy } from "@/application/access";
import type { Dependencies, Links } from "@/application/ports";
import { randomUUID } from "node:crypto";
import { calendarFile } from "./calendar";
import type { Environment } from "./env";
import { createAssistant } from "./ai";
import { createMailer } from "./mail";
import { createMessenger, simulatedMessenger } from "./whatsapp";
import { intakeDocument } from "./pdf";
import { zip } from "./zip";
import {
  createUnitOfWork,
  createWaker,
  type Database,
  findProfessionalId,
  openDatabase,
  purgeExpired,
} from "./postgres";
import type { PurgeReport } from "./postgres";
import { createCipher } from "./security/cipher";
import { createPasswordHasher } from "./security/password-hasher";
import { createPostgresRateLimiter } from "./security/postgres-rate-limiter";
import { tokenService } from "./security/token-service";
import { createTotp } from "./security/totp";
import { createValueSigner, type ValueSigner } from "./security/value-signer";

/** O produto montado, do banco ao PDF. Um por processo. */
export interface Server {
  environment: Environment;
  dependencies: Dependencies;
  policy: AccessPolicy;
  /** Para o cookie do aparelho que já entrou. */
  deviceSigner: ValueSigner;
  purge(): Promise<PurgeReport>;
  /** No começo de cada pedido: troca as conexões que morreram enquanto o servidor dormia. */
  wake(): Promise<void>;
  close(): Promise<void>;
}

/** Quem conhece os endereços das telas é a rota, então os links chegam prontos. */
export async function openServer(environment: Environment, createLinks: (site: string) => Links): Promise<Server> {
  const { ai, databaseUrl, keys, mail, requireTotp, setupCode, showcase, site, whatsapp } = environment;
  const { lookupKey } = keys;
  const db = openDatabase(databaseUrl);
  try {
    const professionalId = await requireProfessional(db);
    const clock = { now: () => new Date().toISOString() };
    return {
      environment,
      dependencies: {
        unitOfWork: createUnitOfWork(db, { professionalId, cipher: createCipher(keys.keyring) }),
        clock,
        ids: { next: randomUUID },
        tokens: tokenService,
        passwords: createPasswordHasher(),
        totp: createTotp({ lookupKey }),
        limiter: createPostgresRateLimiter(db, { clock, lookupKey }),
        mailer: createMailer(mail),
        // Vitrine vem primeiro: nem com as chaves certas ela escreve para o número que um visitante digitou.
        messenger: showcase ? simulatedMessenger : whatsapp && createMessenger(whatsapp),
        assistant: createAssistant(ai),
        document: intakeDocument,
        archive: zip,
        calendar: calendarFile,
        links: createLinks(site),
      },
      policy: { requireTotp, isShared: showcase !== null, setupCode: showcase ? null : setupCode },
      deviceSigner: createValueSigner(lookupKey),
      purge: () => purgeExpired(db, clock.now()),
      wake: createWaker(db),
      close: () => db.$client.end(),
    };
  } catch (error) {
    await db.$client.end();
    throw error;
  }
}

async function requireProfessional(db: Database): Promise<string> {
  const id = await findProfessionalId(db);
  if (!id) throw new Error("O banco ainda não tem conta. Rode npm run db:seed.");
  return id;
}
