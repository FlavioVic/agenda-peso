import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { patientGateway } from "@/app/_server/gateways";
import { intake as words } from "@/content/intake";
import { IntakeScreen } from "@/features/intake";
import { paths } from "@/features/shell/paths";

export const metadata: Metadata = { title: words.review.title };

export default async function IntakePage() {
  const patient = await patientGateway();
  const appointment = await patient.appointment();
  if (!appointment) redirect(paths.appointment);
  return <IntakeScreen initial={{ appointment, intake: await patient.intake() }} />;
}
