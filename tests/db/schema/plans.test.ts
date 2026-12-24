import { beforeAll, expect, test } from "vitest";
import type { Repositories } from "@/application/ports";
import { createUnitOfWork, type Database } from "@/infrastructure/postgres";
import { at } from "../../unit/memory/contract/samples";
import { cipher, type Practice, prepareTestDatabase } from "../repositories/database";

const database = prepareTestDatabase();
const TODAY = "2027-03-15";

let practice: Practice;
let queries: { query: string; params: unknown[] }[];
let watched: Database;

/** Cinquenta mil consultas: dezesseis por dia, por oito anos e meio, quase todas no passado. */
beforeAll(async () => {
  watched = database.open({ max: 1, onQuery: (query, params) => queries.push({ query, params }) });
  queries = [];
  practice = await database.createPractice();
  const { professionalId } = practice;
  const { owner } = database;
  await owner`insert into patients (id, professional_id, key, name, phone, created_at)
    select gen_random_uuid(), ${professionalId}, 'paciente ' || n, 'Paciente ' || n, (11900000000 + n)::text, '2018-01-01'
      from generate_series(1, 2000) as n`;
  await owner`insert into appointments (id, professional_id, patient_id, kind, mode, day, start_minute, end_minute,
                                        status, cancelled_by, idempotency_key, created_at)
    select gen_random_uuid(), ${professionalId}, people.ids[1 + n % 2000], 'first', 'online', day,
           480 + n % 16 * 30, 510 + n % 16 * 30, status, case status when 'cancelled' then 'patient'::actor end,
           gen_random_uuid(), day
      from generate_series(0, 49999) as n,
           (select array_agg(id) as ids from patients where professional_id = ${professionalId}) as people,
           lateral (select ${TODAY}::date + 30 - n / 16 as day) as calendar,
           lateral (select (case when day >= ${TODAY} then 'confirmed' when n % 10 = 0 then 'cancelled'
                                 when n % 11 = 0 then 'no_show' else 'completed' end)::appointment_status as status) as state`;
  await owner`insert into appointment_changes (professional_id, appointment_id, type, by, at, day, start_minute)
    select professional_id, id, 'booked', 'patient', created_at, day, start_minute from appointments
     where professional_id = ${professionalId}`;
  await owner`insert into outbox (id, professional_id, key, kind, appointment_id, due_at, status, status_at)
    select gen_random_uuid(), professional_id, 'lembrete:' || id, 'reminder', id, day,
           (case when day >= ${TODAY} then 'pending' else 'sent' end)::notice_status, day
      from appointments where professional_id = ${professionalId}`;
  await owner`insert into audit_log (id, at, professional_id, actor, action, subject_type, subject_id, outcome, request_id)
    select gen_random_uuid(), day, professional_id, 'professional', 'intake_read', 'appointment', id, 'ok', 'x'
      from appointments where professional_id = ${professionalId}`;
  await owner`vacuum analyze`;
}, 60_000);

/** O plano do comando que o repositório mandou de verdade, e não de uma cópia escrita aqui. */
async function plansOf(work: (repositories: Repositories) => Promise<unknown>): Promise<string> {
  queries = [];
  await createUnitOfWork(watched, { professionalId: practice.professionalId, cipher }).run(work);
  const plans = [];
  for (const { query, params } of [...queries]) {
    const rows = await watched.$client.unsafe(`explain (analyze, costs off, timing off) ${query}`, params as never[]);
    plans.push(rows.map((row) => row["QUERY PLAN"]).join("\n"));
  }
  if (process.env.SHOW_PLANS) console.log(plans.join("\n\n"));
  return plans.join("\n\n");
}

const moment = { day: TODAY, start: 600 };

test.each<[string, string, (repositories: Repositories) => Promise<unknown>]>([
  ["hoje", "appointments_by_day", ({ appointments }) => appointments.between(TODAY, TODAY)],
  ["semana", "appointments_by_day", ({ appointments }) => appointments.between(TODAY, "2027-03-21")],
  ["próxima consulta", "appointments_confirmed_by_end", ({ appointments }) => appointments.firstEndingAfter(moment)],
  ["sem desfecho", "appointments_confirmed_by_end", ({ appointments }) => appointments.unresolved(moment)],
  [
    "novidades",
    "appointment_changes_by_time",
    ({ appointments }) => appointments.changesSince(at("00:00", "2027-04-12")),
  ],
  ["fila de avisos", "outbox_open", ({ notices }) => notices.openForPatients()],
  [
    "avisos a despachar",
    "outbox_open",
    ({ notices }) => notices.claim({ kinds: ["near_change"], now: at("09:00"), leaseUntil: at("09:05"), limit: 10 }),
  ],
  [
    "consultas futuras do número",
    "appointments_by_patient",
    ({ appointments }) => appointments.countUpcoming("11900000007", moment),
  ],
  ["últimos acessos", "audit_log_by_time", ({ audit }) => audit.recent(50)],
])("%s usa índice com 50 mil consultas", async (_name, indexName, work) => {
  const plan = await plansOf(work);
  expect(plan).toContain(indexName);
  expect(plan).not.toMatch(/Seq Scan on (appointments|appointment_changes|outbox|audit_log)/);
});
