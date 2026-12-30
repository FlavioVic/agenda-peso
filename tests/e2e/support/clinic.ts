import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import type { BookingInput, PatientGateway } from "@/application/contracts";
import { createPatientUseCases } from "@/application/patient-use-cases";
import type { Dependencies, PatientSession } from "@/application/ports";
import { createLinks } from "@/app/_server/links";
import type { Instant } from "@/domain/scheduling/types";
import { calendarFile } from "@/infrastructure/calendar";
import { zip } from "@/infrastructure/zip";
import { createUnitOfWork, findProfessionalId, openDatabase } from "@/infrastructure/postgres";
import { createCipher } from "@/infrastructure/security/cipher";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { createPostgresRateLimiter } from "@/infrastructure/security/postgres-rate-limiter";
import { tokenService } from "@/infrastructure/security/token-service";
import { applicationUrl, copyDatabase, keys, SECRETS, SETTINGS } from "./database";
import { START } from "./moment";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const CLOCK = new URL("./server-clock.mjs", import.meta.url).href;
const FIRST_PORT = Number(process.env.E2E_PORT ?? 3410);

export const PASSWORD = "uma mesa perto da janela";

/** O aparelho de quem marcou antes de a história começar. */
export type EarlierPatient = PatientGateway & { link(): Promise<string> };

/** Um consultório inteiro, com servidor e banco próprios. Cada processo de teste tem o seu, e ninguém divide agenda. */
export type Clinic = Awaited<ReturnType<typeof openClinic>>;

export async function openClinic(index: number) {
  const name = `ap_e2e_${index}`;
  const port = FIRST_PORT + index;
  const url = `http://127.0.0.1:${port}`;
  const database = await copyDatabase(name);
  const db = openDatabase(applicationUrl(name), { max: 2 });
  const professionalId = (await findProfessionalId(db))!;
  const unitOfWork = createUnitOfWork(db, { professionalId, cipher: createCipher(keys.keyring) });
  const passwordHash = await createPasswordHasher().hash(PASSWORD);
  const server = await startServer(port, {
    ...SECRETS,
    DATABASE_URL: applicationUrl(name),
    APP_URL: url,
    NODE_ENV: "production",
  });

  let shift = 0;
  const now = (): Instant => new Date(Date.now() + shift).toISOString();
  const clock = { now };
  const { lookupKey } = keys;
  const dependencies: Omit<Dependencies, "passwords" | "totp" | "mailer" | "document"> = {
    unitOfWork,
    clock,
    ids: { next: randomUUID },
    tokens: tokenService,
    limiter: createPostgresRateLimiter(db, { clock, lookupKey }),
    calendar: calendarFile,
    archive: zip,
    links: createLinks(url),
    messenger: null,
    assistant: null,
  };

  async function travelTo(moment: Instant) {
    shift = Date.parse(moment) - Date.now();
    server.send({ storyNow: moment });
    await once(server, "message");
  }

  return {
    url,
    now,
    /** Só o servidor. Quem leva os navegadores junto é a fixture `travelTo`. */
    travelTo,

    async startOver() {
      await travelTo(START);
      await database.empty(passwordHash);
      await unitOfWork.run(({ settings }) => settings.save(SETTINGS));
    },

    forgetsPassword: database.forgetPassword,

    /** Marca pelos mesmos casos de uso do servidor, para a história que começa com a consulta já marcada. */
    async book(visit: Omit<BookingInput, "idempotencyKey">): Promise<EarlierPatient> {
      const gateway = createPatientUseCases(dependencies as Dependencies, rememberInMemory());
      const booked = await gateway.book({ ...visit, idempotencyKey: randomUUID() });
      if (!booked.ok) throw new Error(`Não deu para marcar: ${booked.error}`);
      return { ...gateway, link: gateway.privateLink };
    },

    async close() {
      server.kill();
      if (server.exitCode === null) await once(server, "exit");
      await Promise.all([db.$client.end(), database.close()]);
    },
  };
}

function rememberInMemory(): PatientSession {
  const kept: Record<"link" | "unlock", string | null> = { link: null, unlock: null };
  return {
    origin: { address: "10.0.0.1", device: "Chrome no Android", requestId: randomUUID() },
    read: async () => ({ ...kept }),
    keep: async (name, value) => void (kept[name] = value),
    forget: async (name) => void (kept[name] = null),
  };
}

async function startServer(port: number, variables: Record<string, string>): Promise<ChildProcess> {
  const server = spawn(
    process.execPath,
    ["--import", CLOCK, "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)],
    {
      cwd: ROOT,
      env: { ...process.env, ...variables, STORY_NOW: START } as NodeJS.ProcessEnv,
      stdio: ["ignore", "pipe", "inherit", "ipc"],
    },
  );
  await new Promise<void>((resolve, reject) => {
    server.once("exit", (code) => reject(new Error(`O servidor saiu com ${code} antes de atender.`)));
    server.stdout!.on("data", (text) => String(text).includes("Ready") && resolve());
  });
  return server;
}
