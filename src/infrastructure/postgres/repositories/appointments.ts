import { and, asc, count, desc, eq, gte, lte, sql } from "drizzle-orm";
import type { AppointmentChange, AppointmentRepository, Change } from "@/application/ports";
import { fail, ok } from "@/domain/result";
import type { AppointmentStatus, Slot } from "@/domain/scheduling/types";
import { DEADLOCK, EXCLUSION_VIOLATION, violates } from "../errors";
import { appointmentChanges, appointments, patients } from "../schema";
import { selectAppointments, toAppointment, withAppointments } from "./appointment-records";
import type { Scope } from "./scope";

const CHANGE_OF: Record<AppointmentStatus, AppointmentChange["type"]> = {
  cancelled: "cancelled",
  completed: "completed",
  no_show: "no_show",
  confirmed: "reopened",
};

const at = ({ day, start }: Slot) => sql`(${day}, ${start})`;
const endsAt = sql`(${appointments.day}, ${appointments.endMinute})`;
const isConfirmed = sql`${appointments.status} = 'confirmed'`;

export function createAppointmentRepository(scope: Scope): AppointmentRepository {
  const { tx, professionalId } = scope;
  const isOne = (id: string) => and(eq(appointments.professionalId, professionalId), eq(appointments.id, id));

  const record = (appointmentId: string, type: AppointmentChange["type"], change: Change, slot: Slot) =>
    tx
      .insert(appointmentChanges)
      .values({ professionalId, appointmentId, type, ...change, day: slot.day, startMinute: slot.start });

  return {
    async add({ start, end, ...appointment }, change) {
      // Hora ocupada e chave de tentativa repetida caem no mesmo "não entrou", sem derrubar a transação.
      const added = await tx
        .insert(appointments)
        .values({ ...appointment, professionalId, startMinute: start, endMinute: end, createdAt: change.at })
        .onConflictDoNothing()
        .returning({ id: appointments.id });
      if (added.length === 0) return fail("slot_taken");
      await record(appointment.id, "booked", change, { day: appointment.day, start });
      return ok(null);
    },

    async move(id, to, change) {
      try {
        // A transação de dentro é um ponto de retorno: se a hora estiver ocupada, a de fora continua de pé.
        await tx.transaction((inner) =>
          inner
            .update(appointments)
            .set({
              day: to.day,
              startMinute: to.start,
              endMinute: to.end,
              status: "confirmed",
              cancelledBy: null,
              sequence: sql`${appointments.sequence} + 1`,
            })
            .where(isOne(id)),
        );
      } catch (error) {
        // Sem a trava da agenda, dois que chegam juntos podem esperar um pelo outro: o banco solta um, e a hora é do outro.
        if (violates(error, EXCLUSION_VIOLATION) || violates(error, DEADLOCK)) return fail("slot_taken");
        throw error;
      }
      await record(id, "rescheduled", change, to);
      return ok(null);
    },

    async setStatus(id, status, change) {
      const [changed] = await tx
        .update(appointments)
        .set({
          status,
          cancelledBy: status === "cancelled" ? change.by : null,
          sequence: sql`${appointments.sequence} + 1`,
        })
        .where(isOne(id))
        .returning({ day: appointments.day, start: appointments.startMinute });
      if (!changed) throw new Error("Esta consulta não existe.");
      await record(id, CHANGE_OF[status], change, changed);
    },

    async hold(id) {
      // `no key`: quem só aponta para a consulta, como um link novo, não precisa esperar.
      await tx.select({ id: appointments.id }).from(appointments).where(isOne(id)).for("no key update");
    },

    async find(id) {
      const [row] = await selectAppointments(scope, eq(appointments.id, id));
      return row ? toAppointment(row) : null;
    },

    async findByKey(idempotencyKey) {
      const [row] = await selectAppointments(scope, eq(appointments.idempotencyKey, idempotencyKey));
      return row ? toAppointment(row) : null;
    },

    async between(from, to) {
      const rows = await selectAppointments(scope, gte(appointments.day, from), lte(appointments.day, to)).orderBy(
        asc(appointments.day),
        asc(appointments.startMinute),
        asc(appointments.createdAt),
      );
      return rows.map(toAppointment);
    },

    async firstEndingAfter(moment) {
      const [row] = await selectAppointments(scope, isConfirmed, sql`${endsAt} > ${at(moment)}`)
        .orderBy(asc(appointments.day), asc(appointments.endMinute))
        .limit(1);
      return row ? toAppointment(row) : null;
    },

    async unresolved(moment) {
      const rows = await selectAppointments(scope, isConfirmed, sql`${endsAt} <= ${at(moment)}`).orderBy(
        asc(appointments.day),
        asc(appointments.endMinute),
      );
      return rows.map(toAppointment);
    },

    async changesSince(since) {
      const rows = await tx
        .select({
          id: appointmentChanges.id,
          type: appointmentChanges.type,
          by: appointmentChanges.by,
          at: appointmentChanges.at,
          appointmentId: appointmentChanges.appointmentId,
        })
        .from(appointmentChanges)
        .where(and(eq(appointmentChanges.professionalId, professionalId), gte(appointmentChanges.at, since)))
        .orderBy(desc(appointmentChanges.at), desc(appointmentChanges.insertionOrder));
      return withAppointments(scope, rows);
    },

    async ofPatient(patientId) {
      const rows = await selectAppointments(scope, eq(appointments.patientId, patientId)).orderBy(
        desc(appointments.day),
        desc(appointments.startMinute),
        desc(appointments.createdAt),
      );
      return rows.map(toAppointment);
    },

    async markComing(id) {
      await tx.update(appointments).set({ comingSequence: appointments.sequence }).where(isOne(id));
    },

    async upcomingOf(phone, moment) {
      const rows = await selectAppointments(
        scope,
        eq(patients.phone, phone),
        isConfirmed,
        sql`${endsAt} > ${at(moment)}`,
      ).orderBy(asc(appointments.day), asc(appointments.startMinute), asc(appointments.createdAt));
      return rows.map(toAppointment);
    },

    async countUpcoming(phone, moment) {
      const [row] = await tx
        .select({ total: count() })
        .from(appointments)
        .innerJoin(patients, eq(patients.id, appointments.patientId))
        .where(
          and(
            eq(patients.professionalId, professionalId),
            eq(patients.phone, phone),
            isConfirmed,
            sql`${endsAt} > ${at(moment)}`,
          ),
        );
      return row!.total;
    },
  };
}
