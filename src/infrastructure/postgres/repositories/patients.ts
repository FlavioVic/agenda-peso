import { and, asc, eq, isNull, sql } from "drizzle-orm";
import type { PatientRepository } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import type { Slot } from "@/domain/scheduling/types";
import { UNIQUE_VIOLATION, violates } from "../errors";
import { appointments, patients } from "../schema";
import type { Scope } from "./scope";

// Só cadastro apagado fica sem telefone, e ele não passa por `isMine`.
const fields = { id: patients.id, name: patients.name, phone: sql<string>`${patients.phone}` };

/** Um valor digitado não pode virar curinga do LIKE. */
const containing = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;

export function createPatientRepository({ tx, professionalId }: Scope): PatientRepository {
  const isMine = and(eq(patients.professionalId, professionalId), isNull(patients.erasedAt));

  return {
    async findOrAdd({ id, key, name, phone, createdAt }) {
      const [patient] = await tx
        .insert(patients)
        .values({ id, professionalId, key, name, phone, createdAt })
        // Regravar a própria chave devolve a linha que já existe e a segura até o fim da transação.
        .onConflictDoUpdate({ target: [patients.professionalId, patients.key], set: { key } })
        .returning(fields);
      return patient!;
    },

    async update({ id, key, name, phone }) {
      try {
        await tx.transaction((inner) =>
          inner
            .update(patients)
            .set({ key, name, phone })
            .where(and(isMine, eq(patients.id, id))),
        );
        return ok(null);
      } catch (error) {
        if (!violates(error, UNIQUE_VIOLATION)) throw error;
        const [existing] = await tx
          .select({ id: patients.id })
          .from(patients)
          .where(and(isMine, eq(patients.key, key)));
        return fail("already_exists", existing && { existingId: existing.id });
      }
    },

    async find(id) {
      const [patient] = await tx
        .select(fields)
        .from(patients)
        .where(and(isMine, eq(patients.id, id)));
      return patient ?? null;
    },

    samePhone: (phone) =>
      tx
        .select(fields)
        .from(patients)
        .where(and(isMine, eq(patients.phone, phone)))
        .orderBy(asc(patients.createdAt)),

    async search(text, moment) {
      const rows = await tx
        .select({ ...fields, next: nextVisit(tx, moment), lastVisit: lastVisit(tx) })
        .from(patients)
        .where(and(isMine, sql`${patients.key} like ${containing(text)}`))
        // Sem isto, "Álvaro" viria depois de "Zilda".
        .orderBy(sql`${patients.name} collate "pt-BR-x-icu"`, asc(patients.createdAt));
      return rows;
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
