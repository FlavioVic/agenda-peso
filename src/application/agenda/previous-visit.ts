import type { PreviousVisit } from "@/application/contracts";
import type { AppointmentRecord, Repositories } from "@/application/ports";
import { agreementItems } from "@/domain/patient/agreement";
import { compareSlots } from "@/domain/scheduling/time";

/** A última consulta feita antes desta, com o que ficou escrito nela. */
export async function findPrevious(
  {
    appointments,
    notes,
    agreements,
    measurements,
  }: Pick<Repositories, "appointments" | "notes" | "agreements" | "measurements">,
  visit: AppointmentRecord,
): Promise<PreviousVisit | null> {
  const visits = await appointments.ofPatient(visit.patient.id);
  const previous = visits.find(
    ({ status, day, start }) => status === "completed" && compareSlots({ day, start }, visit) < 0,
  );
  if (!previous) return null;
  const note = await notes.find(previous.id);
  // Da mais velha para a mais nova: medida refeita no mesmo dia fica com o último valor.
  const latest = new Map(
    (await measurements.ofPatient(visit.patient.id))
      .filter(({ day }) => day === previous.day)
      .map(({ measureId, value }) => [measureId, value]),
  );
  return {
    appointmentId: previous.id,
    day: previous.day,
    note: note?.text || null,
    agreement: agreementItems((await agreements.find(previous.id))?.text ?? ""),
    measures: [...latest].map(([measureId, value]) => ({ measureId, value })),
  };
}
