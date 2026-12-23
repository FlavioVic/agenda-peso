import "./theme.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site-header";
import { APP_NAME } from "@/config";

export const metadata: Metadata = {
  title: { default: `${APP_NAME}: consultas de nutrição`, template: `%s | ${APP_NAME}` },
  description: "Marque sua consulta e responda à anamnese antes do encontro.",
  robots: { index: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <SiteHeader />
        <main>{children}</main>
      </body>
    </html>
  );
}
