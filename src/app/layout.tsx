import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { system } from "@/content/system";
import { SHADE } from "@/design/tokens";
import { ClockProvider } from "@/features/shell";
import "@/features/ui/base.css";
import { AppNavigation } from "./_client/app-navigation";
import { getServer } from "./_server/server";

export async function generateMetadata(): Promise<Metadata> {
  // Antes de qualquer variável de ambiente: o build roda em máquina que não tem nenhuma.
  await connection();
  const { environment } = await getServer();
  return {
    metadataBase: new URL(environment.site),
    title: { default: system.productName, template: `%s · ${system.productName}` },
    applicationName: system.productName,
    appleWebApp: { title: system.productName, capable: false },
    // O iPhone sublinharia sozinho datas e horas no meio do texto.
    formatDetection: { telephone: false, date: false, address: false, email: false },
  };
}

export const viewport: Viewport = {
  themeColor: SHADE.ground,
  colorScheme: "dark",
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Toda página nasce no pedido. Numa pronta desde o build o nonce da CSP não chega, e nenhum script roda.
  await connection();
  return (
    <html lang="pt-BR">
      <body>
        <ClockProvider initial={new Date().toISOString()}>
          <AppNavigation>{children}</AppNavigation>
        </ClockProvider>
      </body>
    </html>
  );
}
