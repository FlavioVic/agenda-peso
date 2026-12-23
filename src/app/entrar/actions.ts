"use server";

import { redirect } from "next/navigation";
import { agendaPath } from "./destination";
import { verifyPassword } from "@/server/crypto";
import { env } from "@/server/env";
import { withinLimit } from "@/server/rate-limit";
import { clientAddress, endProfessionalSession, startProfessionalSession } from "@/server/session";

export async function signIn(_previous: string, form: FormData): Promise<string> {
  const windowSeconds = 15 * 60;
  // O limite geral segura um ataque vindo de muitos endereços; é folgado para não travar o dono.
  const allowed =
    (await withinLimit(`signin:${await clientAddress()}`, { max: 8, windowSeconds })) &&
    (await withinLimit("signin", { max: 200, windowSeconds }));
  if (!allowed) return "Muitas tentativas. Espere 15 minutos e tente de novo.";
  const password = String(form.get("password") ?? "").slice(0, 200);
  if (!(await verifyPassword(password, env("PROFESSIONAL_PASSWORD_HASH")))) return "Senha incorreta.";
  await startProfessionalSession();
  redirect(agendaPath(form.get("consulta")));
}

export async function signOut() {
  await endProfessionalSession();
  redirect("/entrar");
}
