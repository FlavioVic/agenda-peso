import type { Metadata } from "next";
import { patientGateway } from "@/app/_server/gateways";
import { appointment } from "@/content/appointment";
import { AppointmentScreen } from "@/features/appointment";

export const metadata: Metadata = { title: appointment.title };

export default async function AppointmentPage() {
  return <AppointmentScreen initial={await (await patientGateway()).appointment()} />;
}
