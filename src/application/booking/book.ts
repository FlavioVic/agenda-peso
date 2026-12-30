import { z } from "zod";
import { attempt } from "@/application/shared/limits";
import { type IssuedToken, issueLink } from "@/application/access/links";
import { grantUnlock } from "@/application/access/unlock";
import { addVisit } from "@/application/agenda/change-visit";
import { loadAgenda } from "@/application/agenda/load-agenda";
import type { BookingInput, PatientAppointment, PatientError, PatientGateway } from "@/application/contracts";
import type { AppointmentRecord, Dependencies, PatientSession, Repositories } from "@/application/ports";
import { id, kind, mode, person, slot } from "@/application/shared/schemas";
import { isFullName, parseName, patientKey } from "@/domain/patient/name";
import { parsePhone } from "@/domain/patient/phone";
import { fail, ok, type Result } from "@/domain/result";
import { isOpenToPatient } from "@/domain/scheduling/availability";
import { slotAt } from "@/domain/scheduling/time";
import { findLinkedVisit } from "./linked-visit";
import { toPatientAppointment } from "./patient-appointment";

const bookingSchema = z.object({ ...slot.shape, ...person.shape, kind, mode, idempotencyKey: id });

/** Quem marca para a família inteira cabe aqui. Quem quer trancar a agenda, não. */
const MAX_UPCOMING = 3;

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "limiter">;
type Refusal = PatientError<"book">;

interface Booked {
  view: PatientAppointment;
  /** Nulos quando este aparelho já tinha o link desta consulta. */
  link: IssuedToken | null;
  unlock: IssuedToken | null;
}

export const book =
  (deps: Deps, session: PatientSession): PatientGateway["book"] =>
  async (input) => {
    const checked = check(input);
    if (!checked.ok) return checked;
    const booked = await bookOnce(deps, session, checked.value);
    if (!booked.ok) return booked;
    const { view, link, unlock } = booked.value;
    if (link) await session.keep("link", link.token, link.expiresAt);
    if (unlock) await session.keep("unlock", unlock.token, unlock.expiresAt);
    return ok(view);
  };

function check(input: BookingInput): Result<BookingInput, Refusal> {
  const request = bookingSchema.safeParse(input);
  if (!request.success) return fail("invalid_visit");
  const name = parseName(request.data.name);
  if (!name || !isFullName(name)) return fail("invalid_name", { fieldId: "name" });
  const phone = parsePhone(request.data.phone);
  if (!phone) return fail("invalid_phone", { fieldId: "phone" });
  return ok({ ...request.data, name, phone });
}

/** A resposta da primeira tentativa pode ter se perdido na rede. Repetir não gasta limite nem marca de novo. */
async function bookOnce(deps: Deps, session: PatientSession, input: BookingInput): Promise<Result<Booked, Refusal>> {
  const repeated = await deps.unitOfWork.run((repositories) => answerRepeated(repositories, deps, session, input));
  if (repeated) return repeated;

  // `too_many` não diz qual limite foi: quem testa números alheios não aprende nada.
  const fromAddress = await attempt(deps.limiter, [["book", session.origin.address]]);
  if (!fromAddress.allowed) return fail("too_many");
  const today = await attempt(deps.limiter, [
    ["bookDay", session.origin.address],
    ["bookAll", "practice"],
  ]);
  if (!today.allowed) return fail("too_many");

  const booked = await deps.unitOfWork.changeAgenda(
    async (repositories) =>
      // De novo, agora com a agenda parada: dois toques seguidos chegam juntos.
      (await answerRepeated(repositories, deps, session, input)) ?? addBooking(repositories, deps, input),
  );
  if (!booked.ok) await today.giveBack();
  return booked;
}

async function answerRepeated(
  repositories: Repositories,
  deps: Deps,
  session: PatientSession,
  { idempotencyKey, name, phone }: BookingInput,
): Promise<Result<Booked, Refusal> | null> {
  const appointment = await repositories.appointments.findByKey(idempotencyKey);
  if (!appointment) return null;
  const { patient } = appointment;
  // A chave sozinha não basta: quem descobrisse uma ganharia o link de outra pessoa.
  if (patientKey(patient.name, patient.phone) !== patientKey(name, phone)) return fail("invalid_visit");
  const linked = await findLinkedVisit(repositories, deps, session);
  return ok(await welcome(repositories, deps, appointment, linked?.appointment.id === appointment.id));
}

async function addBooking(
  repositories: Repositories,
  deps: Deps,
  { kind, mode, day, start, name, phone, idempotencyKey }: BookingInput,
): Promise<Result<Booked, Refusal>> {
  const now = deps.clock.now();
  const agenda = await loadAgenda(repositories, deps, { from: day, to: day });
  const { durationMinutes, modes } = agenda.rules.kinds[kind];
  if (!modes.includes(mode)) return fail("invalid_visit");
  if (!isOpenToPatient(agenda, { day, start }, { now, duration: durationMinutes })) return fail("slot_taken");
  const upcoming = await repositories.appointments.countUpcoming(phone, slotAt(now));
  if (upcoming >= MAX_UPCOMING) return fail("too_many");

  const patient = await repositories.patients.findOrAdd({
    id: deps.ids.next(),
    key: patientKey(name, phone),
    name,
    phone,
    createdAt: now,
  });
  const visit = { patientId: patient.id, kind, mode, day, start, end: start + durationMinutes, idempotencyKey };
  const added = await addVisit(repositories, deps, visit, "patient");
  return added.ok ? ok(await welcome(repositories, deps, added.value)) : added;
}

/** Quem marcou sai com o link guardado e as respostas abertas neste aparelho. */
async function welcome(
  repositories: Repositories,
  deps: Deps,
  appointment: AppointmentRecord,
  alreadyLinked = false,
): Promise<Booked> {
  const view = toPatientAppointment(appointment, await repositories.settings.read(), deps.clock.now());
  if (alreadyLinked) return { view, link: null, unlock: null };
  const link = await issueLink(repositories, deps, appointment, "booking");
  const unlock = await grantUnlock(repositories, deps, appointment, { hash: link.hash, createdBy: "booking" });
  return { view, link, unlock };
}
