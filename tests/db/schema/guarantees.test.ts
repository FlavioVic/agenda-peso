import { randomBytes, randomUUID } from "node:crypto";
import type postgres from "postgres";
import { beforeAll, describe, expect, test } from "vitest";
import { book } from "../../unit/memory/contract/samples";
import { type Practice, prepareTestDatabase } from "../repositories/database";

const database = prepareTestDatabase();
const { owner } = database;
const application = database.application.$client;

const DENIED = { code: "42501" };
const OVERLAP = { code: "23P01" };
const CHECK = { code: "23514" };
const UNIQUE = { code: "23505" };
const REFERENCE = { code: "23503" };

let practice: Practice;
let patientId: string;
let appointmentId: string;

beforeAll(async () => {
  practice = await database.createPractice();
  const booked = await practice.unitOfWork.run(async (repositories) => {
    const visit = await book(repositories, { day: "2030-01-07", start: 600, end: 660 });
    await repositories.intakes.append({
      appointmentId: visit.id,
      version: 1,
      answers: { goals: ["energy"] },
      consentVersion: "2026-12-24",
      submittedAt: "2030-01-05T10:00:00.000Z",
    });
    await repositories.audit.append({
      id: randomUUID(),
      at: "2030-01-05T10:00:00.000Z",
      actor: "professional",
      action: "intake_read",
      subject: { type: "appointment", id: visit.id },
      intakeVersion: 1,
      outcome: "ok",
      sessionId: null,
      requestId: "pedido-1",
    });
    return visit;
  });
  patientId = booked.patientId;
  appointmentId = booked.id;
});

/** Direto na tabela, sem passar por repositório nenhum. */
const insertVisit = (sql: postgres.Sql, changes: Record<string, unknown> = {}) =>
  sql`insert into appointments ${sql({
    id: randomUUID(),
    professional_id: practice.professionalId,
    patient_id: patientId,
    kind: "first",
    mode: "online",
    day: "2030-01-07",
    start_minute: 700,
    end_minute: 760,
    status: "confirmed",
    cancelled_by: null,
    idempotency_key: randomUUID(),
    created_at: "2030-01-01T10:00:00.000Z",
    ...changes,
  })}`;

describe("agenda", () => {
  test.each([
    ["igual", 600, 660],
    ["entra no meio", 630, 690],
    ["termina dentro", 570, 601],
    ["cabe dentro", 615, 630],
    ["engole a outra", 540, 720],
  ])("inserção direta sobreposta é recusada, até com o papel dono: %s", async (_name, start_minute, end_minute) => {
    await expect(insertVisit(owner, { start_minute, end_minute })).rejects.toMatchObject(OVERLAP);
    await expect(insertVisit(application, { start_minute, end_minute })).rejects.toMatchObject(OVERLAP);
  });

  test("vizinhas encostadas, outro dia, cancelada e outro profissional são aceitos", async () => {
    await insertVisit(application, { start_minute: 540, end_minute: 600 });
    await insertVisit(application, { start_minute: 660, end_minute: 700 });
    await insertVisit(application, { day: "2030-01-08", start_minute: 600, end_minute: 660 });
    await insertVisit(application, {
      start_minute: 600,
      end_minute: 660,
      status: "cancelled",
      cancelled_by: "patient",
    });
    const other = await database.createPractice();
    const { start } = await other.unitOfWork.run((repositories) => book(repositories, { day: "2030-01-07" }));
    expect(start).toBe(600);
  });

  test("falta e atendida continuam donas da hora; cancelada só volta se a hora estiver livre", async () => {
    const id = randomUUID();
    await insertVisit(application, { id, day: "2030-01-09" });
    for (const status of ["no_show", "completed"]) {
      await application`update appointments set status = ${status} where id = ${id}`;
      await expect(insertVisit(application, { day: "2030-01-09" })).rejects.toMatchObject(OVERLAP);
    }
    await application`update appointments set status = 'cancelled', cancelled_by = 'patient' where id = ${id}`;
    await insertVisit(application, { day: "2030-01-09" });
    await expect(
      application`update appointments set status = 'confirmed', cancelled_by = null where id = ${id}`,
    ).rejects.toMatchObject(OVERLAP);
  });

  test.each([
    ["fim antes do começo", { start_minute: 800, end_minute: 790 }],
    ["sem duração", { start_minute: 800, end_minute: 800 }],
    ["antes da meia-noite", { start_minute: -30, end_minute: 30 }],
    ["depois da meia-noite", { start_minute: 1430, end_minute: 1450 }],
    ["cancelada sem dizer por quem", { status: "cancelled" }],
    ["confirmada dizendo quem cancelou", { cancelled_by: "patient" }],
  ])("consulta impossível é recusada: %s", async (_name, changes) => {
    await expect(insertVisit(owner, { day: "2030-02-01", ...changes })).rejects.toMatchObject(CHECK);
  });

  test("consulta, anotação e link não apontam para dado de outro profissional", async () => {
    const { professionalId } = await database.createPractice();
    await expect(
      insertVisit(application, { professional_id: professionalId, day: "2030-02-02" }),
    ).rejects.toMatchObject(REFERENCE);
    await expect(
      application`insert into notes values (${appointmentId}, ${professionalId}, 1, now(), 'k', '\\x00')`,
    ).rejects.toMatchObject(REFERENCE);
    await expect(
      application`insert into access_tokens (hash, professional_id, appointment_id, use, created_by, created_at, expires_at)
                  values (${randomBytes(32)}, ${professionalId}, ${appointmentId}, 'link', 'booking', now(), now())`,
    ).rejects.toMatchObject(REFERENCE);
  });

  test("dois períodos do mesmo dia da semana não se cruzam", async () => {
    const period = (start: number, end: number) =>
      application`insert into working_hours values (${practice.professionalId}, 1, ${start}, ${end})`;
    await period(480, 720);
    await period(720, 1080);
    await expect(period(700, 730)).rejects.toMatchObject(OVERLAP);
  });

  test("aviso com chave repetida não entra", async () => {
    const enqueue = () =>
      application`insert into outbox (id, professional_id, key, kind, appointment_id, due_at)
                  values (${randomUUID()}, ${practice.professionalId}, 'lembrete:1', 'reminder', ${appointmentId}, now())`;
    await enqueue();
    await expect(enqueue()).rejects.toMatchObject(UNIQUE);
  });
});

describe("trilha", () => {
  const attempts = (sql: postgres.Sql) => [
    sql`update audit_log set outcome = 'denied'`,
    sql`delete from audit_log`,
    sql`truncate audit_log`,
  ];

  test("a aplicação não altera, não apaga e não esvazia", async () => {
    for (const attempt of attempts(application)) await expect(attempt).rejects.toMatchObject(DENIED);
  });

  test("nem o dono do banco, por engano", async () => {
    for (const attempt of attempts(owner)) await expect(attempt).rejects.toMatchObject(DENIED);
    const [log] = await owner`select count(*)::int as lines from audit_log`;
    expect(log!.lines).toBe(1);
  });

  test("a aplicação não desliga o gatilho nem muda a estrutura", async () => {
    for (const attempt of [
      application`alter table audit_log disable trigger all`,
      application`drop trigger audit_log_only_grows on audit_log`,
      application`alter table patients add column extra text`,
      application`drop table notes`,
      application`create table extra (id integer)`,
      application`create or replace function refuse_change() returns trigger language plpgsql as 'begin return new; end'`,
      application`set role agenda_peso`,
    ]) {
      await expect(attempt).rejects.toMatchObject(DENIED);
    }
  });
});

describe("anamnese enviada", () => {
  test("a aplicação só acrescenta", async () => {
    await expect(application`update intake_versions set version = 9`).rejects.toMatchObject(DENIED);
    await expect(application`delete from intake_versions`).rejects.toMatchObject(DENIED);
    await expect(application`truncate intake_versions`).rejects.toMatchObject(DENIED);
  });

  test("o dono não muda nem apaga; só a troca de chave passa", async () => {
    await expect(owner`update intake_versions set submitted_at = now()`).rejects.toMatchObject(DENIED);
    await expect(
      owner`update intake_versions set key_id = 'nova', sealed = '\\x01', consent_version = 'outra'`,
    ).rejects.toMatchObject(DENIED);
    await expect(owner`delete from intake_versions`).rejects.toMatchObject(DENIED);
    await expect(owner`truncate intake_versions cascade`).rejects.toMatchObject(DENIED);

    await owner.begin(async (sql) => {
      const changed = await sql`update intake_versions set key_id = 'nova', sealed = '\\x01'`;
      expect(changed.count).toBe(1);
      await sql.rollback();
    });
  });

  test("a versão repetida e a de consulta sem anamnese não entram", async () => {
    const add = (visit: string, version: number) =>
      application`insert into intake_versions values
        (${visit}, ${version}, ${practice.professionalId}, '2026-12-24', now(), 'k', '\\x00')`;
    await expect(add(appointmentId, 1)).rejects.toMatchObject(UNIQUE);
    await expect(add(randomUUID(), 1)).rejects.toMatchObject(REFERENCE);
  });
});

describe("segredos", () => {
  test("link, sessão, código e contador só entram como hash de 32 bytes", async () => {
    const short = randomBytes(31);
    const id = practice.professionalId;
    for (const attempt of [
      application`insert into access_tokens (hash, professional_id, appointment_id, use, created_by, created_at, expires_at)
                  values (${short}, ${id}, ${appointmentId}, 'link', 'booking', now(), now())`,
      application`insert into staff_sessions (id, professional_id, hash, device, started_at, expires_at)
                  values (${randomUUID()}, ${id}, ${short}, 'x', now(), now())`,
      application`insert into recovery_codes values (${id}, ${short})`,
      application`insert into rate_limits values (${short}, 1, now())`,
    ]) {
      await expect(attempt).rejects.toMatchObject(CHECK);
    }
  });

  test("toda coluna em bytes é hash conferido ou texto cifrado com o nome da chave ao lado", async () => {
    const columns = await owner<{ table: string; column: string }[]>`
      select table_name as table, column_name as column from information_schema.columns
       where table_schema = 'public' and data_type = 'bytea' order by 1, 2`;
    const checks = await owner<{ text: string }[]>`
      select conrelid::regclass || ' ' || pg_get_constraintdef(oid) as text from pg_constraint where contype = 'c'`;
    const keys = await owner<{ table: string; column: string }[]>`
      select table_name as table, column_name as column from information_schema.columns where column_name like '%key_id'`;

    const loose = columns.filter(({ table, column }) => {
      const isDigest = checks.some(
        ({ text }) => text.startsWith(`${table} `) && text.includes(`octet_length(${column}) = 32`),
      );
      const keyName = column === "sealed" ? "key_id" : column.replace("secret", "key_id");
      const hasKey = keys.some((key) => key.table === table && key.column === keyName);
      // O link de um aparelho liberado é referência a um hash que já foi conferido.
      return !isDigest && !hasKey && column !== "link_hash";
    });
    expect(columns.length).toBeGreaterThanOrEqual(12);
    expect(loose).toEqual([]);
  });
});
