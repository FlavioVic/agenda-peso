import { and, asc, eq, inArray } from "drizzle-orm";
import type { Measurement, MeasurementRepository } from "@/application/ports";
import { measurements } from "../schema";
import { openJson, sealedAt, sealJson } from "../sealing";
import type { Scope } from "./scope";

type Figures = Pick<Measurement, "value" | "method">;

export function createMeasurementRepository({ tx, professionalId, cipher }: Scope): MeasurementRepository {
  const isMine = eq(measurements.professionalId, professionalId);

  async function open(row: typeof measurements.$inferSelect): Promise<Measurement> {
    const { value, method } = await openJson<Figures>(cipher, row, sealedAt.measurement(row.id));
    return { id: row.id, patientId: row.patientId, measureId: row.measureId, day: row.day, value, method };
  }

  return {
    async add(added, idempotencyKey) {
      if (added.length === 0) return;
      const patients = [...new Set(added.map(({ patientId }) => patientId))];
      await tx
        .delete(measurements)
        .where(and(isMine, eq(measurements.idempotencyKey, idempotencyKey), inArray(measurements.patientId, patients)));
      const rows = added.map(async ({ value, method, ...measurement }) => ({
        ...measurement,
        professionalId,
        idempotencyKey,
        ...(await sealJson(cipher, { value, method } satisfies Figures, sealedAt.measurement(measurement.id))),
      }));
      // Dois toques ao mesmo tempo: nenhum viu o outro para apagar, e o segundo não soma.
      await tx
        .insert(measurements)
        .values(await Promise.all(rows))
        .onConflictDoNothing();
    },

    async find(id) {
      const [row] = await tx
        .select()
        .from(measurements)
        .where(and(isMine, eq(measurements.id, id)));
      return row ? open(row) : null;
    },

    async remove(id) {
      await tx.delete(measurements).where(and(isMine, eq(measurements.id, id)));
    },

    async ofPatient(patientId) {
      const rows = await tx
        .select()
        .from(measurements)
        .where(and(isMine, eq(measurements.patientId, patientId)))
        .orderBy(asc(measurements.day), asc(measurements.insertionOrder));
      return Promise.all(rows.map(open));
    },
  };
}
