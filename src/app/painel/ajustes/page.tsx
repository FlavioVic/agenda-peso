import type { Metadata } from "next";
import { SettingsScreen } from "@/app/_client/pending";
import { needsSecondFactor, staffPage } from "@/app/_server/pages";
import { settings } from "@/content/settings";
import { paths } from "@/features/shell/paths";

export const metadata: Metadata = { title: settings.title };

export default async function SettingsPage() {
  // Falta ligar o código que a instalação exige: quem mostra como é o layout, no lugar do painel inteiro.
  if (await needsSecondFactor()) return null;
  return staffPage(
    paths.settings,
    async (staff) => ({ settings: await staff.settings(), security: await staff.security() }),
    (initial) => <SettingsScreen initial={initial} />,
  );
}
