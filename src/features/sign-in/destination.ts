import { paths, type Path } from "@/features/shell";

const WANTED = "depois";

/** Quem abriu o link do e-mail sem estar dentro volta para ele depois da senha. */
export const signInFor = (path: Path): Path =>
  path === paths.today ? paths.signIn : `${paths.signIn}?${new URLSearchParams({ [WANTED]: path })}`;

/** Foi mandada para cá do meio do painel, e não abriu a entrada por querer. */
export const wasSentHere = (address: string) => address.includes(`?${WANTED}=`);

/** Só leva a um lugar do painel: o endereço veio da barra, e qualquer pessoa pode ter escrito outro ali. */
export function destinationIn(address: string): Path {
  const wanted = new URLSearchParams(address.split("?")[1] ?? "").get(WANTED);
  return wanted && /^\/painel(\/[\w-]+)*(\?[\w=&%.*+-]*)?$/.test(wanted) ? (wanted as Path) : paths.today;
}
