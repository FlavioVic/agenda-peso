import { z } from "zod";
import { issueLink } from "@/application/access/links";
import type { PatientInput, StaffError, StaffGateway } from "@/application/contracts";
import { checkPerson } from "@/application/patients/check-person";
import type { AppointmentRecord, Dependencies, PatientRecord, Repositories } from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { InvalidRequest, parseRequest } from "@/application/shared/request";
import { id, kind, mode, person, slot } from "@/application/shared/schemas";
import { patientKey } from "@/domain/patient/name";
import { fail, ok, type Result } from "@/domain/result";
import { compareSlots, DAY_MINUTES } from "@/domain/scheduling/time";
import { addVisit, moveVisit } from "./change-visit";

const bookingSchema = z.object({
  ...slot.shape,
  kind,
  mode,
  patient: z.union([z.object({ id: z.string() }), person]),
  idempotencyKey: id,
});
type Booking = z.infer<typeof bookingSchema>;

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "links">;
type Refusal = StaffError<"createAppointment">;

/**
 * O encaixe entra fora do expediente, no intervalo e sobre bloqueio. Só não entra em cima de outra consulta, e quem
 * garante isso é o repositório.
 */
export const createAppointment =
  (deps: Deps): StaffGateway["createAppointment"] =>
  async (input) => {
    const booking = parseRequest(bookingSchema, input);
    const created = await deps.unitOfWork.changeAgenda(async (repositories) => {
      const appointment = await createOnce(repositories, deps, booking);
      if (!appointment.ok) return appointment;
      const { token } = await issueLink(repositories, deps, appointment.value, "professional");
      return ok({ id: appointment.value.id, token });
    });
    if (!created.ok) return created;
    return ok({ id: created.value.id, privateLink: deps.links.privateLink(created.value.token) });
  };

async function createOnce(
  repositories: Repositories,
  deps: Deps,
  { patient: chosen, kind, mode, day, start, idempotencyKey }: Booking,
): Promise<Result<AppointmentRecord, Refusal>> {
  const patient = await resolvePatient(repositories, deps, chosen);
  if (!patient.ok) return patient;
  const repeated = await repositories.appointments.findByKey(idempotencyKey);
  if (repeated) {
    const isSame = repeated.patient.id === patient.value.id && repeated.kind === kind && repeated.mode === mode;
    if (!isSame) throw new InvalidRequest("Chave de tentativa de outra consulta.");
    if (compareSlots(repeated, { day, start }) === 0) return ok(repeated);
    // A resposta se perdeu e a pessoa escolheu outra hora: a consulta é uma só, e vale a última escolha.
    if (start + repeated.end - repeated.start > DAY_MINUTES) return fail("past_midnight");
    return moveVisit(repositories, deps, repeated, { day, start }, "professional");
  }
  const { rules } = await repositories.settings.read();
  const end = start + rules.kinds[kind].durationMinutes;
  // Não cabe no dia. A tela não oferece, e o dia seguinte é outra agenda.
  if (end > DAY_MINUTES) return fail("past_midnight");
  const visit = { patientId: patient.value.id, kind, mode, day, start, end, idempotencyKey };
  return addVisit(repositories, deps, visit, "professional");
}

/** Pelo cadastro, ninguém redigita nome e ninguém vira duas fichas. */
async function resolvePatient(
  repositories: Repositories,
  { clock, ids }: Deps,
  chosen: { id: string } | PatientInput,
): Promise<Result<PatientRecord, Refusal>> {
  if ("id" in chosen) {
    const patient = await findPatient(repositories, chosen.id);
    return patient ? ok(patient) : fail("not_found");
  }
  const checked = checkPerson(chosen);
  if (!checked.ok) return checked;
  const key = patientKey(checked.value.name, checked.value.phone);
  return ok(await repositories.patients.findOrAdd({ ...checked.value, key, id: ids.next(), createdAt: clock.now() }));
}
