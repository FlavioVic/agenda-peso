import { eq, sql } from "drizzle-orm";
import type { Instant } from "@/domain/scheduling/types";
import type { Database } from "./client";
import { professionals, settings } from "./schema";

export interface PurgeReport {
  intakes: number;
  drafts: number;
  patients: number;
  links: number;
  sessions: number;
  notices: number;
  counters: number;
  /** Consultas canceladas ou com falta que passaram do prazo e ficaram, porque têm anotação ou medida no dia. */
  keptVisits: string[];
  /** Pacientes cujo último registro tem mais de 20 anos. Não saem sozinhos: alguém decide. */
  pastRetention: string[];
}

/** Aplica os prazos de guarda. Uma vez por dia basta, e repetir não faz mal. */
export async function purgeExpired(db: Database, now: Instant): Promise<PurgeReport> {
  return db.transaction(async (tx) => {
    // É a única tarefa do servidor que pode levar mais que o limite de uma visita.
    await tx.execute(sql`set local statement_timeout = 0`);
    const [row] = await tx.execute<{ report: PurgeReport }>(sql`select purge_expired(${now}) as report`);
    return row!.report;
  });
}

/** `request` respeita a guarda de 20 anos. `legal_order` passa por cima dela. */
export type ErasureReason = "request" | "legal_order";
export type ErasureOutcome = "erased" | "kept_record" | "unresolved_visit" | "not_found";

/** Só com o papel dono do banco. A linha na trilha é gravada pela própria função, também quando ela nega. */
export async function erasePatient(db: Database, patientId: string, reason: ErasureReason): Promise<ErasureOutcome> {
  const [row] = await db.execute<{ outcome: ErasureOutcome }>(
    sql`select erase_patient(${patientId}, ${reason}) as outcome`,
  );
  return row!.outcome;
}

/** A conta deste consultório. Existe uma só: duas aqui é erro de instalação, e adivinhar seria mostrar a ficha errada. */
export async function findProfessionalId(db: Database): Promise<string | null> {
  const rows = await db.select({ id: professionals.id }).from(professionals).limit(2);
  if (rows.length > 1) throw new Error("Há mais de uma conta neste banco.");
  return rows[0]?.id ?? null;
}

/** Cria a conta sem senha e sem nome, ou devolve a que já existe. */
export async function ensureProfessional(db: Database): Promise<{ id: string; isNew: boolean }> {
  return db.transaction(async (tx) => {
    // Dois seeds ao mesmo tempo criariam duas contas.
    await tx.execute(sql`lock table ${professionals} in share row exclusive mode`);
    const [existing] = await tx
      .select({ id: professionals.id, configured: settings.professionalId })
      .from(professionals)
      .leftJoin(settings, eq(settings.professionalId, professionals.id))
      .limit(1);
    if (existing) return { id: existing.id, isNew: existing.configured === null };
    const [created] = await tx.insert(professionals).values({}).returning({ id: professionals.id });
    return { id: created!.id, isNew: true };
  });
}
