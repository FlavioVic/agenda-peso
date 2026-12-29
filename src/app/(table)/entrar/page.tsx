import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isSignedIn } from "@/app/_server/pages";
import { getServer } from "@/app/_server/server";
import { signIn } from "@/content/sign-in";
import { paths } from "@/features/shell/paths";
import { SignInScreen } from "@/features/sign-in";

export const metadata: Metadata = { title: signIn.title };

export default async function SignInPage() {
  // A resposta da própria entrada redesenha esta página. Mandar embora ali cortaria a janela que está abrindo.
  const isAnswering = (await headers()).has("next-action");
  if (!isAnswering && (await isSignedIn())) redirect(paths.today);
  const { showcase } = (await getServer()).environment;
  return <SignInScreen initial={{ isShared: showcase !== null }} />;
}
