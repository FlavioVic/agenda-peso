import { sql } from "drizzle-orm";
import type { Database } from "./client";

type Command = "select" | "insert" | "update" | "delete";

/**
 * O que a aplicação pode fazer em cada tabela, e nada além disso. Ela não muda estrutura, não esvazia tabela,
 * não altera trilha, histórico, aceite nem anamnese enviada. Tabela nova sem linha aqui derruba um teste.
 */
export const APPLICATION_GRANTS: Record<string, Command[]> = {
  professionals: ["select", "update"],
  settings: ["select", "insert", "update"],
  services: ["select", "insert", "update"],
  working_hours: ["select", "insert", "delete"],
  blocks: ["select", "insert", "delete"],
  holiday_years: ["select", "insert"],
  patients: ["select", "insert", "update"],
  appointments: ["select", "insert", "update"],
  appointment_changes: ["select", "insert"],
  access_tokens: ["select", "insert", "update"],
  staff_sessions: ["select", "insert", "update"],
  recovery_codes: ["select", "insert", "update", "delete"],
  rate_limits: ["select", "insert", "update", "delete"],
  consents: ["select", "insert"],
  intakes: ["select", "insert", "update"],
  intake_versions: ["select", "insert"],
  intake_summaries: ["select", "insert"],
  intake_drafts: ["select", "insert", "update", "delete"],
  measurements: ["select", "insert", "update", "delete"],
  notes: ["select", "insert", "update"],
  agreements: ["select", "insert", "update"],
  outbox: ["select", "insert", "update"],
  audit_log: ["select", "insert"],
};

/** Para o banco que chega só com o dono, como o da hospedagem. Rodar de novo troca a senha. */
export async function ensureApplicationRole(db: Database, role: string, password: string): Promise<void> {
  const [known] = await db.execute(sql`select 1 from pg_roles where rolname = ${role}`);
  const command = sql.raw(known ? "alter role" : "create role");
  // Comando de papel não aceita parâmetro. A senha só tem letra, número, - e _, conferidos na leitura do ambiente.
  await db.execute(sql`${command} ${sql.identifier(role)} login password ${sql.raw(`'${password}'`)}`);
}

/** Pode rodar de novo a qualquer hora: tira tudo e devolve só o que está na lista. */
export async function grantApplication(db: Database, role: string): Promise<void> {
  const application = sql.identifier(role);
  await db.transaction(async (tx) => {
    await tx.execute(sql`revoke all on all tables in schema public from ${application}`);
    await tx.execute(sql`revoke create on schema public from ${application}`);
    await tx.execute(sql`grant usage on schema public to ${application}`);
    for (const [table, commands] of Object.entries(APPLICATION_GRANTS)) {
      await tx.execute(sql`grant ${sql.raw(commands.join(", "))} on table ${sql.identifier(table)} to ${application}`);
    }
    // O Postgres deixa qualquer papel chamar função nova, e num banco restaurado todas são novas. As de extensão ficam.
    const ours = await tx.execute<{ signature: string }>(sql`
      select p.oid::regprocedure::text as signature from pg_proc p
      where p.pronamespace = 'public'::regnamespace
        and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`);
    for (const { signature } of ours) {
      await tx.execute(sql`revoke all on function ${sql.raw(signature)} from public, ${application}`);
    }
    await tx.execute(sql`grant execute on function purge_expired(timestamptz) to ${application}`);
    // Só o pedido comum, que recusa quem tem prontuário. Ordem da Justiça é com o dono do banco, por script.
    await tx.execute(sql`grant execute on function erase_on_request(uuid) to ${application}`);
  });
}
