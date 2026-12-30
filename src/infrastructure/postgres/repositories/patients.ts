import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import type { ErasureOutcome, PatientRepository } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import type { Slot } from "@/domain/scheduling/types";
import { UNIQUE_VIOLATION, violates } from "../errors";
import { appointments, measurements, patients } from "../schema";
import { readFootprint } from "./footprint";
import type { Scope } from "./scope";

// Só cadastro apagado fica sem telefone, e ele não passa por `isMine`.
const fields = { id: patients.id, name: patients.name, phone: sql<string>`${patients.phone}` };

/** Um valor digitado não pode virar curinga do LIKE. */
const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export function createPatientRepository(scope: Scope): PatientRepository {
  const { tx, professionalId } = scope;
  const isKnown = and(eq(patients.professionalId, professionalId), isNull(patients.erasedAt));
  // A que foi juntada em outra não aparece em lugar nenhum: só serve para reconhecer quem volta.
  const isMine = and(isKnown, isNull(patients.mergedInto));

  async function find(id: string) {
    const [patient] = await tx
      .select(fields)
      .from(patients)
      .where(and(isMine, eq(patients.id, id)));
    return patient ?? null;
  }

  const joinedTo = (id: string) =>
    tx
      .select(fields)
      .from(patients)
      .where(and(isKnown, eq(patients.mergedInto, id)))
      .orderBy(asc(patients.createdAt));

  /** A ficha juntada nesta que tem a chave pedida passa a ter o nome antigo: é a mesma pessoa, de qualquer jeito. */
  async function swapWithJoined(joinedId: string, id: string) {
    const [current] = await tx.select().from(patients).where(eq(patients.id, id));
    await tx
      .update(patients)
      .set({ key: `joined:${joinedId}` })
      .where(eq(patients.id, joinedId));
    return () =>
      tx
        .update(patients)
        .set({ key: current!.key, name: current!.name, phone: current!.phone })
        .where(eq(patients.id, joinedId));
  }

  return {
    async findOrAdd({ id, key, name, phone, createdAt }) {
      const [patient] = await tx
        .insert(patients)
        .values({ id, professionalId, key, name, phone, createdAt })
        // Regravar a própria chave devolve a linha que já existe e a segura até o fim da transação.
        .onConflictDoUpdate({ target: [patients.professionalId, patients.key], set: { key } })
        .returning({ ...fields, mergedInto: patients.mergedInto });
      const { mergedInto, ...found } = patient!;
      return (mergedInto && (await find(mergedInto))) || found;
    },

    async update({ id, key, name, phone }) {
      const [holder] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(and(isKnown, eq(patients.key, key), eq(patients.mergedInto, id)));
      const giveOldName = holder && (await swapWithJoined(holder.id, id));
      try {
        await tx.transaction((inner) =>
          inner
            .update(patients)
            .set({ key, name, phone })
            .where(and(isMine, eq(patients.id, id))),
        );
        await giveOldName?.();
        return ok(null);
      } catch (error) {
        if (!violates(error, UNIQUE_VIOLATION)) throw error;
        const [existing] = await tx
          .select({ id: sql<string>`coalesce(${patients.mergedInto}, ${patients.id})` })
          .from(patients)
          .where(and(isKnown, eq(patients.key, key)));
        return fail("already_exists", existing && { existingId: existing.id });
      }
    },

    find,

    samePhone: (phone) =>
      tx
        .select(fields)
        .from(patients)
        .where(and(isMine, eq(patients.phone, phone)))
        .orderBy(asc(patients.createdAt)),

    async search(text, moment) {
      const rows = await tx
        .select({ ...fields, next: nextVisit(tx, moment), lastVisit: lastVisit(tx), calledAt: patients.calledAt })
        .from(patients)
        .where(and(isMine, sql`${patients.key} like ${containing(text)}`))
        // Sem isto, "Álvaro" viria depois de "Zilda".
        .orderBy(sql`${patients.name} collate "pt-BR-x-icu"`, asc(patients.createdAt));
      return rows;
    },

    async noteCall(id, at) {
      await tx
        .update(patients)
        .set({ calledAt: at })
        .where(and(isMine, eq(patients.id, id)));
    },

    async lastCall(id) {
      const [row] = await tx
        .select({ calledAt: patients.calledAt })
        .from(patients)
        .where(and(isMine, eq(patients.id, id)));
      return row?.calledAt ?? null;
    },

    joinedTo,

    async join(id, into) {
      // A ficha antes das consultas: quem estiver marcando com estes dados termina primeiro, e a consulta dele vem junto.
      await tx
        .update(patients)
        .set({ mergedInto: into })
        .where(and(isKnown, or(eq(patients.id, id), eq(patients.mergedInto, id))));
      for (const table of [appointments, measurements])
        await tx
          .update(table)
          .set({ patientId: into, movedFrom: sql`coalesce(${table.movedFrom}, ${id})` })
          .where(and(eq(table.professionalId, professionalId), eq(table.patientId, id)));
    },

    async separate(id) {
      for (const table of [appointments, measurements])
        await tx
          .update(table)
          .set({ patientId: id, movedFrom: null })
          .where(and(eq(table.professionalId, professionalId), eq(table.movedFrom, id)));
      await tx
        .update(patients)
        .set({ mergedInto: null })
        .where(and(isKnown, eq(patients.id, id)));
    },

    async footprint(id) {
      return readFootprint(scope, [id, ...(await joinedTo(id)).map((joined) => joined.id)]);
    },

    async erase(id) {
      const [row] = await tx.execute<{ outcome: ErasureOutcome }>(sql`select erase_on_request(${id}) as outcome`);
      return row!.outcome;
    },
  };
}

const nextVisit = (tx: Scope["tx"], { day, start }: Slot) =>
  sql<(Slot & { appointmentId: string }) | null>`(${tx
    .select({
      next: sql`jsonb_build_object('appointmentId', ${appointments.id}, 'day', ${appointments.day}, 'start', ${appointments.startMinute})`,
    })
    .from(appointments)
    .where(
      and(
        eq(appointments.patientId, patients.id),
        eq(appointments.status, "confirmed"),
        sql`(${appointments.day}, ${appointments.endMinute}) > (${day}, ${start})`,
      ),
    )
    .orderBy(asc(appointments.day), asc(appointments.startMinute))
    .limit(1)})`;

const lastVisit = (tx: Scope["tx"]) =>
  sql<string | null>`(${tx
    .select({ day: sql`max(${appointments.day})` })
    .from(appointments)
    .where(and(eq(appointments.patientId, patients.id), eq(appointments.status, "completed")))})`;
