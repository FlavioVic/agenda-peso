import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isDemo } from "@/config";
import { requireAppointment } from "@/server/session";
import { IntakeForm } from "./intake-form";

export const metadata: Metadata = { title: "Anamnese" };

export default async function IntakePage() {
  const appointment = await requireAppointment();
  if (appointment.hasIntake || appointment.status !== "confirmed") redirect("/consulta");
  return <IntakeForm appointmentId={appointment.id} patientName={appointment.patientName} showExample={isDemo()} />;
}
