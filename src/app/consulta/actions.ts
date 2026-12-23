"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { normalizePhone } from "@/domain/patient";
import { cancelAppointment, type Failure, rescheduleAppointment, type Slot } from "@/server/appointments";
import { db } from "@/server/db/client";
import { findAppointment } from "@/server/db/queries";
import { submitIntake } from "@/server/intakes";
import { intakeNotice, sendMail } from "@/server/notifications";
import { withinLimit } from "@/server/rate-limit";
import { clientAddress, endPatientSession, requireAppointment, startPatientSession } from "@/server/session";

const ATTEMPTS = { max: 10, windowSeconds: 15 * 60 };

const CHANGE_ERRORS: Record<Failure, string> = {
  slot_taken: "Esse horário acabou de ser ocupado. Escolha outro, por favor.",
  too_late: "O prazo para mudar esta consulta pela página já passou.",
  not_found: "Esta consulta não está mais ativa.",
  invalid_service: "Não deu para mudar esta consulta.",
};

export interface AccessState {
  code: string;
  phone: string;
  error: string;
}

/** O código sozinho não basta: o WhatsApp informado na marcação funciona como segundo dado. */
export async function openAppointment(_previous: AccessState, form: FormData): Promise<AccessState> {
  const code = String(form.get("code") ?? "")
    .trim()
    .toUpperCase();
  const typedPhone = String(form.get("phone") ?? "");
  const phone = normalizePhone(typedPhone);
  // O React limpa o formulário depois da ação; devolver o que foi digitado deixa a pessoa conferir.
  const refuse = (error: string) => ({ code, phone: typedPhone, error });
  const allowed = [await withinLimit(`open:ip:${await clientAddress()}`, ATTEMPTS), await withinLimit(`open:code:${code}`, ATTEMPTS)].every(
    Boolean,
  );
  if (!allowed) return refuse("Muitas tentativas. Espere 15 minutos e tente de novo.");

  const appointment = await findAppointment(db(), { code });
  if (!appointment || appointment.patientPhone !== phone) {
    return refuse("Não achei uma consulta com esse código e esse WhatsApp. Confira os dois.");
  }
  await startPatientSession(appointment.id);
  redirect("/consulta");
}

export async function leaveAppointment() {
  await endPatientSession();
  redirect("/consulta");
}

export async function cancelMine() {
  const appointment = await requireAppointment();
  const result = await cancelAppointment(appointment.id, "patient");
  redirect(result.ok ? "/consulta" : "/consulta?aviso=nao-cancelada");
}

export async function rescheduleMine(slot: Slot): Promise<string> {
  const appointment = await requireAppointment();
  const result = await rescheduleAppointment(appointment.id, slot, "patient");
  if (result.ok) redirect("/consulta?aviso=remarcada");
  return CHANGE_ERRORS[result.reason];
}

/** Devolve `null` quando deu certo. Quem navega é a tela, depois de apagar o rascunho do navegador. */
export async function sendIntake(input: { answers: unknown; consent: boolean }) {
  const appointment = await requireAppointment();
  const result = await submitIntake(appointment.id, input);
  if (result.ok) {
    after(() => sendMail(intakeNotice(appointment)));
    return null;
  }
  if (result.reason === "already_submitted") return null;
  if (result.reason === "invalid") return { message: "Falta conferir uma resposta.", fieldId: result.fieldId };
  if (result.reason === "consent") return { message: "O consentimento é necessário para enviar.", fieldId: null };
  return { message: "Esta consulta não está mais ativa.", fieldId: null };
}
