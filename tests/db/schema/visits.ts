import type { NewPatient, Repositories } from "@/application/ports";
import type { AppointmentStatus, Day, Instant } from "@/domain/scheduling/types";
import { appointment, digest, patient } from "../../unit/memory/contract/samples";

/** Dez da manhã em São Paulo, que é uma da tarde em UTC. */
export const at10 = (day: Day, minutes = 0): Instant =>
  new Date(Date.parse(`${day}T13:00:00.000Z`) + minutes * 60_000).toISOString();
export const by = (day: Day) => ({ by: "professional" as const, at: at10(day) });

export interface Visit {
  id: string;
  patientId: string;
}

/** Consulta às 10h com anamnese enviada, aceite, rascunho e link. */
export async function visitWithIntake(
  repositories: Repositories,
  day: Day,
  status: AppointmentStatus,
  owner: NewPatient = { ...patient(), createdAt: at10(day, -1440) },
): Promise<Visit> {
  const { id: patientId } = await repositories.patients.findOrAdd(owner);
  const visit = appointment(patientId, { day, start: 600, end: 660 });
  await repositories.appointments.add(visit, by(day));
  if (status !== "confirmed") await repositories.appointments.setStatus(visit.id, status, by(day));
  const appointmentId = visit.id;
  await repositories.consents.add({
    appointmentId,
    version: "2026-12-24",
    textHash: digest(),
    mode: "online",
    acceptedAt: at10(day, -600),
  });
  await repositories.intakes.append({
    appointmentId,
    version: 1,
    answers: { goals: ["energy"] },
    consentVersion: "2026-12-24",
    submittedAt: at10(day, -500),
  });
  const summary = { overview: "Quer mais energia.", points: [], questions: [] };
  await repositories.intakes.addSummary({ appointmentId, version: 1, summary, createdAt: at10(day, -450) });
  await repositories.drafts.save({
    appointmentId,
    answers: { goals: ["sleep"] },
    screenId: "goals",
    revision: 1,
    savedAt: at10(day, -400),
  });
  return { id: appointmentId, patientId };
}

export const kept = async ({ intakes, consents, drafts }: Repositories, { id }: Visit) => ({
  // O resumo da IA vive e some junto com as respostas de que fala.
  intake: (await intakes.ofAppointment(id)).length > 0 || (await intakes.summaryOf(id, 1)) !== null,
  consent: (await consents.latest(id)) !== null,
  draft: (await drafts.find(id)) !== null,
});
