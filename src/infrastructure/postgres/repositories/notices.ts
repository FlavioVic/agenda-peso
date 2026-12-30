import { and, asc, desc, eq, gte, inArray, isNull, lte, or, type SQL, sql } from "drizzle-orm";
import type { NoticeRepository } from "@/application/ports";
import { PATIENT_NOTICE_KINDS } from "@/domain/notices/types";
import type { Instant } from "@/domain/scheduling/types";
import { outbox } from "../schema";
import { withAppointments } from "./appointment-records";
import type { Scope } from "./scope";

const fields = {
  id: outbox.id,
  key: outbox.key,
  kind: outbox.kind,
  appointmentId: outbox.appointmentId,
  dueAt: outbox.dueAt,
  status: outbox.status,
  attempts: outbox.attempts,
};

// Escrito por extenso, e não com `inArray`, para o Postgres reconhecer o índice parcial `outbox_open`.
const isOpen = sql`${outbox.status} in ('pending', 'prepared')`;

/** Ninguém está com ele na mão, ou quem estava caiu. */
const isFree = (now: Instant) => or(isNull(outbox.leasedUntil), lte(outbox.leasedUntil, now));

export function createNoticeRepository(scope: Scope): NoticeRepository {
  const { tx, professionalId } = scope;
  const isMine = eq(outbox.professionalId, professionalId);

  const select = async (...conditions: SQL[]) =>
    withAppointments(
      scope,
      await tx
        .select(fields)
        .from(outbox)
        .where(and(isMine, ...conditions))
        .orderBy(asc(outbox.dueAt), asc(outbox.insertionOrder)),
    );

  return {
    async enqueue(notices) {
      if (notices.length === 0) return;
      await tx
        .insert(outbox)
        .values(notices.map((notice) => ({ ...notice, professionalId })))
        .onConflictDoNothing({ target: [outbox.professionalId, outbox.key] });
    },

    find: async (id) => (await select(eq(outbox.id, id)))[0] ?? null,

    findOpen: async (appointmentId, kind) =>
      (await select(isOpen, eq(outbox.appointmentId, appointmentId), eq(outbox.kind, kind)))[0] ?? null,

    openForPatients: () => select(isOpen, inArray(outbox.kind, [...PATIENT_NOTICE_KINDS])),

    async setStatus(id, status, at) {
      await tx
        .update(outbox)
        .set({ status, statusAt: at, leasedUntil: null })
        .where(and(isMine, eq(outbox.id, id)));
    },

    async dismissOpen(appointmentId, kinds, at) {
      if (kinds.length === 0) return;
      await tx
        .update(outbox)
        .set({ status: "dismissed", statusAt: at, leasedUntil: null })
        .where(and(isMine, isOpen, eq(outbox.appointmentId, appointmentId), inArray(outbox.kind, kinds)));
    },

    async claim({ kinds, now, leaseUntil, limit }) {
      // `skip locked`: o segundo despachante passa por cima do que o primeiro está pegando, em vez de esperar.
      const due = tx.$with("due").as(
        tx
          .select({ id: outbox.id })
          .from(outbox)
          .where(
            and(isMine, eq(outbox.status, "pending"), inArray(outbox.kind, kinds), lte(outbox.dueAt, now), isFree(now)),
          )
          .orderBy(asc(outbox.dueAt), asc(outbox.insertionOrder))
          .limit(limit)
          .for("update", { skipLocked: true }),
      );
      const claimed = await tx
        .with(due)
        .update(outbox)
        .set({ attempts: sql`${outbox.attempts} + 1`, leasedUntil: leaseUntil })
        .from(due)
        .where(eq(outbox.id, due.id))
        .returning(fields);
      return withAppointments(
        scope,
        claimed.sort((a, b) => a.dueAt.localeCompare(b.dueAt)),
      );
    },

    async reserve(ids, { now, leaseUntil }) {
      if (ids.length === 0) return [];
      const reserved = await tx
        .update(outbox)
        .set({ attempts: sql`${outbox.attempts} + 1`, leasedUntil: leaseUntil })
        .where(and(isMine, inArray(outbox.id, ids), eq(outbox.status, "pending"), isFree(now)))
        .returning(fields);
      return withAppointments(
        scope,
        reserved.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)),
      );
    },

    async sentSince(at) {
      const rows = await tx
        .select({ ...fields, sentAt: outbox.statusAt })
        .from(outbox)
        .where(
          and(
            isMine,
            eq(outbox.status, "sent"),
            inArray(outbox.kind, [...PATIENT_NOTICE_KINDS]),
            gte(outbox.statusAt, at),
          ),
        )
        .orderBy(desc(outbox.statusAt), desc(outbox.insertionOrder));
      return withAppointments(
        scope,
        rows.map((row) => ({ ...row, sentAt: row.sentAt! })),
      );
    },

    async postpone(id, dueAt) {
      await tx
        .update(outbox)
        .set({ dueAt, leasedUntil: null })
        .where(and(isMine, eq(outbox.id, id)));
    },
  };
}
