import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { patientGateway } from "@/app/_server/gateways";
import { appointment as words } from "@/content/appointment";
import { RescheduleScreen } from "@/features/appointment";
import { paths } from "@/features/shell/paths";

export const metadata: Metadata = { title: words.reschedule.open };

export default async function ReschedulePage() {
  const patient = await patientGateway();
  const appointment = await patient.appointment();
  if (!appointment) redirect(paths.appointment);
  return <RescheduleScreen initial={{ appointment, days: await patient.rescheduleOptions() }} />;
}
