import { welcome } from "@/content/welcome";
import { paths } from "@/features/shell";
import { ButtonLink } from "./button";

/** De volta à porta do site, no alto da tela. Só onde não há nada por salvar. */
export const HomeLink = () => (
  <ButtonLink look="text" to={paths.home}>
    {welcome.home}
  </ButtonLink>
);
