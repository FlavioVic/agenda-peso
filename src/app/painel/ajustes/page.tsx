import type { Metadata } from "next";
import { needsSecondFactor, staffPage } from "@/app/_server/pages";
import { settings } from "@/content/settings";
import { paths } from "@/features/shell/paths";
import { SettingsScreen } from "@/features/staff/settings";

export const metadata: Metadata = { title: settings.title };

export default async function SettingsPage() {
  // Falta ligar o código que a instalação exige: o servidor recusa o resto, e a tela abre só nessa parte.
  if (await needsSecondFactor()) return <SettingsScreen initial={null} />;
  return staffPage(
    paths.settings,
    async (staff) => ({ settings: await staff.settings(), security: await staff.security() }),
    (initial) => <SettingsScreen initial={initial} />,
  );
}
