"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { type ContactErrors, contactErrors, professionalContact } from "@/domain/patient";
import { formatShortDay, formatTime } from "@/domain/scheduling/time";
import { bookAppointment, cancelAppointment, type Failure, markSeen, rescheduleAppointment, type Slot } from "@/server/appointments";
import { type BlockInput, blockInput, createBlock, removeBlock, type ScheduleInput, saveSchedule, scheduleInput } from "@/server/schedule";
import { requireProfessional } from "@/server/session";

const ERRORS: Record<Failure, string> = {
  slot_taken: "Esse horário não está mais livre. Escolha outro.",
  too_late: "Esta consulta já começou.",
  not_found: "Esta consulta não está mais ativa.",
  invalid_service: "Este tipo de consulta não pode ser marcado assim.",
};

const id = z.uuid();
const booking = z.object({
  serviceId: z.string(),
  mode: z.enum(["presencial", "online"]),
  day: z.string(),
  start: z.number().int(),
});

export async function bookForPatient(
  rawBooking: z.input<typeof booking>,
  rawContact: unknown,
): Promise<{ message: string; errors?: ContactErrors }> {
  await requireProfessional();
  const slot = booking.safeParse(rawBooking);
  if (!slot.success) return { message: "Confira o tipo, o dia e o horário." };
  const patient = professionalContact.safeParse(rawContact);
  if (!patient.success) return { message: "Confira os dados do paciente.", errors: contactErrors(patient.error) };
  const result = await bookAppointment({ ...slot.data, patient: patient.data }, "professional");
  if (!result.ok) return { message: ERRORS[result.reason] };
  redirect(`/agenda/consultas/${result.value.id}`);
}

export async function rescheduleForPatient(appointmentId: string, slot: Slot): Promise<string> {
  await requireProfessional();
  const result = await rescheduleAppointment(id.parse(appointmentId), slot, "professional");
  if (!result.ok) return ERRORS[result.reason];
  redirect(`/agenda/consultas/${appointmentId}`);
}

export async function cancelForPatient(appointmentId: string) {
  await requireProfessional();
  await cancelAppointment(id.parse(appointmentId), "professional");
  revalidatePath(`/agenda/consultas/${appointmentId}`);
}

export async function acknowledge(appointmentId: string) {
  await requireProfessional();
  await markSeen(id.parse(appointmentId));
}

/** Se houver consultas no período, avisa antes; com `confirmed` o bloqueio é criado assim mesmo. */
export async function addBlock(raw: BlockInput, confirmed: boolean): Promise<{ error?: string; conflict?: string }> {
  await requireProfessional();
  const parsed = blockInput.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const inside = await createBlock(parsed.data, confirmed);
  if (inside.length > 0) {
    const names = inside.slice(0, 4).map((item) => `${item.patientName} (${formatShortDay(item.day)}, ${formatTime(item.start)})`);
    const others = inside.length > names.length ? ` e mais ${inside.length - names.length}` : "";
    return { conflict: `Já há consultas nesse período: ${names.join("; ")}${others}. O bloqueio não cancela ninguém; remarque depois.` };
  }
  revalidatePath("/agenda", "layout");
  return {};
}

export async function deleteBlock(blockId: string) {
  await requireProfessional();
  await removeBlock(id.parse(blockId));
  revalidatePath("/agenda", "layout");
}

export async function updateSchedule(raw: ScheduleInput): Promise<string | null> {
  await requireProfessional();
  const parsed = scheduleInput.safeParse(raw);
  if (!parsed.success) return parsed.error.issues[0]!.message;
  await saveSchedule(parsed.data);
  revalidatePath("/agenda", "layout");
  return null;
}
