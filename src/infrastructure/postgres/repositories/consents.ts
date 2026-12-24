import { and, desc, eq } from "drizzle-orm";
import type { ConsentRepository } from "@/application/ports";
import { consents } from "../schema";
import type { Scope } from "./scope";

export function createConsentRepository({ tx, professionalId }: Scope): ConsentRepository {
  return {
    async add(consent) {
      // Aceitar de novo o mesmo texto não apaga a hora do primeiro aceite.
      await tx
        .insert(consents)
        .values({ ...consent, professionalId })
        .onConflictDoNothing();
    },

    async latest(appointmentId) {
      const [consent] = await tx
        .select({
          appointmentId: consents.appointmentId,
          version: consents.version,
          textHash: consents.textHash,
          mode: consents.mode,
          acceptedAt: consents.acceptedAt,
        })
        .from(consents)
        .where(and(eq(consents.professionalId, professionalId), eq(consents.appointmentId, appointmentId)))
        .orderBy(desc(consents.acceptedAt))
        .limit(1);
      return consent ?? null;
    },
  };
}
