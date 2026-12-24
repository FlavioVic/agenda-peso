import { system } from "@/content/system";
import { staffShell } from "@/content/today";
import { paths } from "@/features/shell/paths";
import { Page } from "@/features/staff/shell";
import { ButtonLink } from "@/features/ui";

export default function PanelNotFound() {
  return (
    <Page id="not-found" title={system.notFound.title} hint={system.notFound.hint}>
      <ButtonLink to={paths.today}>{staffShell.today}</ButtonLink>
    </Page>
  );
}
