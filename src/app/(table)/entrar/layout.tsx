import type { ReactNode } from "react";
import { StaffGatewayProvider } from "@/app/_client/gateways";

export default function SignInLayout({ children }: { children: ReactNode }) {
  return <StaffGatewayProvider>{children}</StaffGatewayProvider>;
}
