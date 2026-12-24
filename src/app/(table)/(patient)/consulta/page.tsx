import type { Metadata } from "next";
import { AppointmentScreen } from "@/app/_client/pending";
import { patientGateway } from "@/app/_server/gateways";
import { appointment } from "@/content/appointment";

export const metadata: Metadata = { title: appointment.title };

export default async function AppointmentPage() {
  return <AppointmentScreen initial={await (await patientGateway()).appointment()} />;
}
