import type { Metadata } from "next";
import { after } from "next/server";
import { hasPatientLink } from "@/app/_server/device-session";
import { patientGateway } from "@/app/_server/gateways";
import { getServer } from "@/app/_server/server";
import { SHARE_IMAGE } from "@/app/share-image";
import { system } from "@/content/system";
import { welcome } from "@/content/welcome";
import { WelcomeScreen } from "@/features/welcome";

const title = system.productName;
const { description } = welcome;

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: "/", locale: "pt_BR", images: [SHARE_IMAGE] },
};

export default async function WelcomePage() {
  // A primeira visita do dia não espera o banco acordar: ele acorda enquanto a pessoa lê esta tela.
  if (!(await hasPatientLink())) {
    after(async () => void (await getServer().catch(() => null)));
    return <WelcomeScreen initial={{ hasAppointment: false }} />;
  }
  const appointment = await (await patientGateway()).appointment();
  return <WelcomeScreen initial={{ hasAppointment: appointment !== null }} />;
}
