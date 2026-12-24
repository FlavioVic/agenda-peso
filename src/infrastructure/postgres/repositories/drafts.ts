import { and, eq } from "drizzle-orm";
import type { DraftRepository } from "@/application/ports";
import type { Answers } from "@/domain/intake/types";
import { fail, ok } from "@/domain/result";
import { intakeDrafts } from "../schema";
import { openJson, sealedAt, sealJson } from "../sealing";
import type { Scope } from "./scope";

export function createDraftRepository({ tx, professionalId, cipher }: Scope): DraftRepository {
  const isOne = (appointmentId: string) =>
    and(eq(intakeDrafts.professionalId, professionalId), eq(intakeDrafts.appointmentId, appointmentId));

  return {
    async find(appointmentId) {
      const [row] = await tx.select().from(intakeDrafts).where(isOne(appointmentId));
      if (!row) return null;
      const { screenId, revision, savedAt } = row;
      const answers = await openJson<Answers>(cipher, row, sealedAt.draft(appointmentId, revision));
      return { appointmentId, answers, screenId, revision, savedAt };
    },

    async save({ appointmentId, answers, screenId, revision, savedAt }) {
      const row = {
        screenId,
        revision,
        savedAt,
        ...(await sealJson(cipher, answers, sealedAt.draft(appointmentId, revision))),
      };
      // Dois aparelhos ao mesmo tempo: só um encontra a revisão anterior ainda no lugar.
      const saved =
        revision === 1
          ? await tx
              .insert(intakeDrafts)
              .values({ appointmentId, professionalId, ...row })
              .onConflictDoNothing()
              .returning({ revision: intakeDrafts.revision })
          : await tx
              .update(intakeDrafts)
              .set(row)
              .where(and(isOne(appointmentId), eq(intakeDrafts.revision, revision - 1)))
              .returning({ revision: intakeDrafts.revision });
      return saved.length > 0 ? ok(null) : fail("conflict");
    },

    async remove(appointmentId) {
      await tx.delete(intakeDrafts).where(isOne(appointmentId));
    },
  };
}
