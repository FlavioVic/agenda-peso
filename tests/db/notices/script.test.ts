import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import { prepareTestDatabase } from "../repositories/database";
import { openFakeSmtp, readMail } from "../../unit/notices/fake-smtp";
import { bookTomorrow } from "./book";

const repository = resolve(import.meta.dirname, "../../..");
const database = prepareTestDatabase();
let smtp: Awaited<ReturnType<typeof openFakeSmtp>>;
afterEach(() => smtp.close());

/** Um processo de verdade, como o agendador do servidor faria. */
const runScript = (smtpUrl: string) =>
  new Promise<{ code: number; output: string }>((done) => {
    execFile(
      resolve(repository, "node_modules/.bin/tsx"),
      ["scripts/dispatch-outbox.ts"],
      {
        cwd: repository,
        env: {
          PATH: process.env.PATH,
          NODE_ENV: "test",
          DATABASE_URL: database.applicationUrl,
          ENCRYPTION_KEYS: `teste-1:${"1a".repeat(32)}`,
          APP_URL: "https://exemplo.test",
          SMTP_URL: smtpUrl,
          MAIL_FROM: "agenda@exemplo.test",
          MAIL_TO: "consultorio@exemplo.test",
        },
      },
      (error, stdout, stderr) => done({ code: error ? Number(error.code) : 0, output: stdout + stderr }),
    );
  });

it(
  "dois processos ao mesmo tempo esvaziam a fila sem repetir e-mail; sem servidor, avisa e guarda",
  { timeout: 90_000 },
  async () => {
    const { unitOfWork } = await database.createPractice();
    const now = new Date().toISOString();
    for (let index = 0; index < 60; index++) await bookTomorrow({ unitOfWork, now, start: 600 + index * 5 });

    smtp = await openFakeSmtp();
    const runs = await Promise.all([runScript(smtp.url), runScript(smtp.url)]);
    expect(runs.map(({ code }) => code)).toEqual([0, 0]);
    expect(smtp.received).toHaveLength(60);
    const mails = smtp.received.map(({ raw }) => readMail(raw));
    expect(new Set(mails.map(({ text }) => text)).size).toBe(60);
    for (const { subject, text, to } of mails) {
      expect(subject).toMatch(/^Nova consulta: /);
      expect(text).toMatch(/https:\/\/exemplo\.test\/painel\/consultas\/[0-9a-f-]{36}$/);
      expect(to).toBe("consultorio@exemplo.test");
    }

    await bookTomorrow({ unitOfWork, now, start: 480 });
    await smtp.close();
    const offline = await runScript(smtp.url);
    expect(offline.code).toBe(1);
    expect(offline.output).toContain("Para tentar de novo: 1");
    expect(offline.output).not.toContain("consultorio@");
    const rows = await database.owner`
    select kind, status, attempts from outbox where kind = 'near_change' and status <> 'sent'
  `;
    expect([...rows]).toEqual([{ kind: "near_change", status: "pending", attempts: 1 }]);
  },
);
