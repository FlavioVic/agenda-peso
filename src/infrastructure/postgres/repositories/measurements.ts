import { and, asc, eq } from "drizzle-orm";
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
    async add(added) {
      if (added.length === 0) return;
      const rows = added.map(async ({ value, method, ...measurement }) => ({
        ...measurement,
        professionalId,
        ...(await sealJson(cipher, { value, method } satisfies Figures, sealedAt.measurement(measurement.id))),
      }));
      await tx.insert(measurements).values(await Promise.all(rows));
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
