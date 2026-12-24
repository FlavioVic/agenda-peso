import { and, desc, eq, gt, gte } from "drizzle-orm";
import type { IntakeRepository, IntakeVersion } from "@/application/ports";
import type { Answers } from "@/domain/intake/types";
import { fail, ok } from "@/domain/result";
import { appointments, intakes, intakeVersions } from "../schema";
import { openJson, sealedAt, sealJson } from "../sealing";
import type { Scope } from "./scope";

export function createIntakeRepository({ tx, professionalId, cipher }: Scope): IntakeRepository {
  const isMine = eq(intakeVersions.professionalId, professionalId);

  const open = async (row: typeof intakeVersions.$inferSelect): Promise<IntakeVersion> => ({
    appointmentId: row.appointmentId,
    version: row.version,
    answers: await openJson<Answers>(cipher, row, sealedAt.intake(row.appointmentId, row.version)),
    consentVersion: row.consentVersion,
    submittedAt: row.submittedAt,
  });

  /** Só um pedido consegue levar a anamnese da versão anterior para esta. */
  async function claimVersion(appointmentId: string, version: number): Promise<boolean> {
    const claimed =
      version === 1
        ? await tx
            .insert(intakes)
            .values({ appointmentId, professionalId, latestVersion: 1 })
            .onConflictDoNothing()
            .returning({ version: intakes.latestVersion })
        : await tx
            .update(intakes)
            .set({ latestVersion: version })
            .where(
              and(
                eq(intakes.professionalId, professionalId),
                eq(intakes.appointmentId, appointmentId),
                eq(intakes.latestVersion, version - 1),
              ),
            )
            .returning({ version: intakes.latestVersion });
    return claimed.length > 0;
  }

  return {
    async append({ appointmentId, version, answers, consentVersion, submittedAt }) {
      if (!(await claimVersion(appointmentId, version))) return fail("conflict");
      const sealed = await sealJson(cipher, answers, sealedAt.intake(appointmentId, version));
      await tx
        .insert(intakeVersions)
        .values({ appointmentId, version, professionalId, consentVersion, submittedAt, ...sealed });
      return ok(null);
    },

    async ofAppointment(appointmentId) {
      const rows = await tx
        .select()
        .from(intakeVersions)
        .where(and(isMine, eq(intakeVersions.appointmentId, appointmentId)))
        .orderBy(desc(intakeVersions.version));
      return Promise.all(rows.map(open));
    },

    async ofPatient(patientId) {
      const rows = await tx
        .select({ version: intakeVersions })
        .from(intakeVersions)
        .innerJoin(appointments, eq(appointments.id, intakeVersions.appointmentId))
        .where(and(isMine, eq(appointments.patientId, patientId)))
        .orderBy(desc(intakeVersions.submittedAt), desc(intakeVersions.version));
      return Promise.all(rows.map(({ version }) => open(version)));
    },

    correctedSince: (at) =>
      tx
        .select({
          appointmentId: intakeVersions.appointmentId,
          version: intakeVersions.version,
          submittedAt: intakeVersions.submittedAt,
        })
        .from(intakeVersions)
        .where(and(isMine, gt(intakeVersions.version, 1), gte(intakeVersions.submittedAt, at)))
        .orderBy(desc(intakeVersions.submittedAt)),
  };
}
