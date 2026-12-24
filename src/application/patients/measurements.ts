import { z } from "zod";
import type { MeasuredValue, StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { day, id as idSchema } from "@/application/shared/schemas";
import { type Reader, trailEntry } from "@/application/shared/trail";
import { normalizeMeasure } from "@/domain/patient/measures";
import { fail, ok } from "@/domain/result";
import { slotAt } from "@/domain/scheduling/time";

const input = z.object({
  day,
  values: z.array(z.object({ measureId: z.string(), value: z.number() })).min(1),
  method: z
    .string()
    .trim()
    .max(60)
    .nullable()
    .transform((text) => text || null),
});

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids">;

/** Tudo ou nada: com uma linha errada, a pessoa corrige e manda a mesma lista de novo. */
export const addMeasurements =
  ({ unitOfWork, clock, ids }: Deps): StaffGateway["addMeasurements"] =>
  async (patientId, typed) => {
    const parsed = input.safeParse(typed);
    if (!parsed.success) return fail("invalid", { fieldId: String(parsed.error.issues[0]!.path[0]) });
    const { day, values, method } = parsed.data;
    if (day > slotAt(clock.now()).day) return fail("invalid", { fieldId: "day" });
    const measured: MeasuredValue[] = [];
    for (const item of values) {
      const value = normalizeMeasure(item);
      const isRepeated = measured.some(({ measureId }) => measureId === item.measureId);
      if (!value || isRepeated) return fail("invalid", { fieldId: item.measureId });
      measured.push(value);
    }
    return unitOfWork.run(async (repositories) => {
      const patient = await findPatient(repositories, patientId);
      if (!patient) return fail("not_found");
      const added = measured.map((item) => ({ ...item, id: ids.next(), patientId, day, method }));
      await repositories.measurements.add(added);
      return ok(null);
    });
  };

export const removeMeasurement =
  (deps: Deps, reader: Reader): StaffGateway["removeMeasurement"] =>
  (id) =>
    deps.unitOfWork.run(async ({ measurements, audit }) => {
      const measurement = idSchema.safeParse(id).success ? await measurements.find(id) : null;
      if (!measurement) return fail("not_found");
      await measurements.remove(id);
      const subject = { type: "patient", id: measurement.patientId } as const;
      await audit.append(trailEntry(deps, reader, { action: "measurement_removed", subject }));
      return ok(null);
    });
