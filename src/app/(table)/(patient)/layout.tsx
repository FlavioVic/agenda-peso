import type { ReactNode } from "react";
import { PatientGatewayProvider } from "@/app/_client/gateways";

export default function PatientLayout({ children }: { children: ReactNode }) {
  return <PatientGatewayProvider>{children}</PatientGatewayProvider>;
}
