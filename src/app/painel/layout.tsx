import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StaffGatewayProvider } from "@/app/_client/gateways";
import { countDueNotices, needsSecondFactor } from "@/app/_server/pages";
import { SecondFactorGate } from "@/features/sign-in";
import { StaffShell } from "@/features/staff/shell";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const dueNotices = await countDueNotices();
  return (
    <StaffGatewayProvider>
      <SecondFactorGate isMissing={dueNotices === null && (await needsSecondFactor())}>
        {/* Nulo sem faltar o código é sessão que acabou: a página ao lado já está mandando para a entrada. */}
        {dueNotices === null ? children : <StaffShell dueNotices={dueNotices}>{children}</StaffShell>}
      </SecondFactorGate>
    </StaffGatewayProvider>
  );
}
