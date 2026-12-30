import { and, desc, eq, gt, isNull, ne, or } from "drizzle-orm";
import type { SessionRepository } from "@/application/ports";
import type { Instant } from "@/domain/scheduling/types";
import { staffSessions } from "../schema";
import type { Scope } from "./scope";

const fields = {
  id: staffSessions.id,
  hash: staffSessions.hash,
  use: staffSessions.use,
  device: staffSessions.device,
  startedAt: staffSessions.startedAt,
  expiresAt: staffSessions.expiresAt,
  idleUntil: staffSessions.idleUntil,
};

export function createSessionRepository({ tx, professionalId }: Scope): SessionRepository {
  const isOpen = and(eq(staffSessions.professionalId, professionalId), isNull(staffSessions.endedAt));
  const isValid = (now: Instant) =>
    and(
      isOpen,
      gt(staffSessions.expiresAt, now),
      or(isNull(staffSessions.idleUntil), gt(staffSessions.idleUntil, now)),
    );

  return {
    async add(session) {
      await tx.insert(staffSessions).values({ ...session, professionalId });
    },

    async find(hash, now) {
      const [session] = await tx
        .select(fields)
        .from(staffSessions)
        .where(and(isValid(now), eq(staffSessions.hash, hash)));
      return session ?? null;
    },

    async touch(id, idleUntil) {
      await tx
        .update(staffSessions)
        .set({ idleUntil })
        .where(and(isOpen, eq(staffSessions.id, id)));
    },

    active: (now) => tx.select(fields).from(staffSessions).where(isValid(now)).orderBy(desc(staffSessions.startedAt)),

    async end(id, at) {
      await tx
        .update(staffSessions)
        .set({ endedAt: at })
        .where(and(isOpen, eq(staffSessions.id, id)));
    },

    async endOthers(keepId, at) {
      await tx
        .update(staffSessions)
        .set({ endedAt: at })
        .where(and(isOpen, ne(staffSessions.id, keepId)));
    },
  };
}
