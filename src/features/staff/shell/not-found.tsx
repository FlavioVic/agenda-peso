import { system } from "@/content/system";
import { staffShell } from "@/content/today";
import { paths } from "@/features/shell/paths";
import { ButtonLink } from "@/features/ui";
import { Page } from "./page";

/** Dentro da moldura do painel: quem abriu um endereço velho continua no trabalho dele. */
export function StaffNotFound() {
  return (
    <Page id="not-found" title={system.notFound.title} hint={system.notFound.hint}>
      <ButtonLink to={paths.today}>{staffShell.today}</ButtonLink>
    </Page>
  );
}
