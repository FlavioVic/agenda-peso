import type { Metadata } from "next";
import { patientGateway } from "@/app/_server/gateways";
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
  const appointment = await (await patientGateway()).appointment();
  return <WelcomeScreen initial={{ hasAppointment: appointment !== null }} />;
}
