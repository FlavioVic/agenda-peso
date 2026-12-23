import { randomInt } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { canPatientChange, freeSlots } from "@/domain/scheduling/availability";
import { diffDays, type Day, fromInstant, isDay, type Minutes, toInstant } from "@/domain/scheduling/time";
import { withAgendaLock } from "./agenda-lock";
import { db } from "./db/client";
import { type AppointmentMode, type Executor, findAppointment, listServices, loadAgenda } from "./db/queries";
import { appointments } from "./db/schema";
import { ensureHolidays } from "./holidays";

export type Actor = "patient" | "professional";

export interface Slot {
  day: Day;
  start: Minutes;
}

export interface NewAppointment extends Slot {
  serviceId: string;
  mode: AppointmentMode;
  patient: { name: string; phone: string; email: string | null };
}

export type Failure = "slot_taken" | "invalid_service" | "not_found" | "too_late";
export type Result<T> = { ok: true; value: T } | { ok: false; reason: Failure };

const fail = (reason: Failure) => ({ ok: false, reason }) as const;

// Sem 0/O, 1/I/L: o código é lido em voz alta e digitado no celular.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newCode = () => Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

const EXCLUSION_VIOLATION = "23P01";

/**
 * Duas camadas contra horário duplo. A fila de `withAgendaLock` faz valer também o intervalo entre
 * consultas e os bloqueios. A restrição de exclusão do banco garante que não haja sobreposição
 * mesmo se alguém escrever sem passar por aqui.
 */
async function changeAgenda<T>(work: (tx: Executor) => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await withAgendaLock(work);
  } catch (error) {
    const cause = error instanceof Error && error.cause ? error.cause : error;
    if ((cause as { code?: string }).code === EXCLUSION_VIOLATION) return fail("slot_taken");
    throw error;
  }
}

async function isOffered(tx: Executor, actor: Actor, slot: Slot, duration: Minutes, now: Date, ignoreId?: string) {
  if (!isDay(slot.day) || !Number.isInteger(slot.start)) return false;
  await ensureHolidays(tx, slot.day, now);
  const agenda = await loadAgenda(tx, slot.day, slot.day);
  const { horizonDays, minNoticeMinutes } = agenda.rules;
  if (actor === "patient" && diffDays(slot.day, fromInstant(now).day) > horizonDays) return false;
  const noticeMinutes = actor === "patient" ? minNoticeMinutes : 0;
  return freeSlots(agenda, slot.day, duration, { now, noticeMinutes, ignoreId }).includes(slot.start);
}

export function bookAppointment(input: NewAppointment, actor: Actor, now = new Date()) {
  return changeAgenda<{ id: string; code: string }>(async (tx) => {
    const service = (await listServices(tx)).find((item) => item.id === input.serviceId);
    if (!service || (input.mode === "online" && !service.allowsOnline)) return fail("invalid_service");
    if (!(await isOffered(tx, actor, input, service.durationMinutes, now))) return fail("slot_taken");

    const [created] = await tx
      .insert(appointments)
      .values({
        code: newCode(),
        serviceId: service.id,
        mode: input.mode,
        startsAt: toInstant(input.day, input.start),
        endsAt: toInstant(input.day, input.start + service.durationMinutes),
        patientName: input.patient.name,
        patientPhone: input.patient.phone,
        patientEmail: input.patient.email,
        seenAt: actor === "professional" ? now : null,
      })
      .returning({ id: appointments.id, code: appointments.code });
    return { ok: true, value: created! };
  });
}

/** Consulta futura e confirmada que este autor ainda pode alterar. */
async function findChangeable(tx: Executor, id: string, actor: Actor, now: Date) {
  const appointment = await findAppointment(tx, { id });
  if (!appointment || appointment.status !== "confirmed") return fail("not_found");
  const { rules } = await loadAgenda(tx, appointment.day, appointment.day);
  const started = toInstant(appointment.day, appointment.start) <= now;
  if (started || (actor === "patient" && !canPatientChange(rules, appointment.day, appointment.start, now))) {
    return fail("too_late");
  }
  return { ok: true, value: appointment } as const;
}

export function rescheduleAppointment(id: string, slot: Slot, actor: Actor, now = new Date()) {
  return changeAgenda<null>(async (tx) => {
    const found = await findChangeable(tx, id, actor, now);
    if (!found.ok) return found;
    // A duração combinada vale mesmo que a configuração do serviço tenha mudado depois.
    const duration = found.value.end - found.value.start;
    if (!(await isOffered(tx, actor, slot, duration, now, id))) return fail("slot_taken");
    await tx
      .update(appointments)
      .set({
        startsAt: toInstant(slot.day, slot.start),
        endsAt: toInstant(slot.day, slot.start + duration),
        seenAt: actor === "professional" ? now : null,
      })
      .where(eq(appointments.id, id));
    return { ok: true, value: null };
  });
}

export function cancelAppointment(id: string, actor: Actor, now = new Date()) {
  return changeAgenda<null>(async (tx) => {
    const found = await findChangeable(tx, id, actor, now);
    if (!found.ok) return found;
    await tx.update(appointments).set({ status: "cancelled" }).where(eq(appointments.id, id));
    return { ok: true, value: null };
  });
}

export async function markSeen(id: string, now = new Date()) {
  await db()
    .update(appointments)
    .set({ seenAt: now })
    .where(and(eq(appointments.id, id), isNull(appointments.seenAt)));
}
