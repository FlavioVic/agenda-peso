import type { Repositories } from "@/application/ports";
import { type Keeping, keepingOf } from "@/domain/patient/retention";
import type { Instant } from "@/domain/scheduling/types";

/** Se o cadastro pode ser apagado hoje, e até quando não. */
export async function readKeeping(
  { appointments, notes, agreements, measurements }: Repositories,
  patientId: string,
  now: Instant,
): Promise<Keeping> {
  const written = [...(await notes.ofPatient(patientId)), ...(await agreements.ofPatient(patientId))];
  return keepingOf(
    {
      visits: await appointments.ofPatient(patientId),
      written: written.map(({ savedAt }) => savedAt),
      measured: (await measurements.ofPatient(patientId)).map(({ day }) => day),
    },
    now,
  );
}
