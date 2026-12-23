import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PatientShell } from "@/components/patient-shell";
import { isProfessional } from "@/server/session";
import { agendaPath } from "./destination";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function SignInPage({ searchParams }: PageProps<"/entrar">) {
  const { consulta } = await searchParams;
  if (await isProfessional()) redirect(agendaPath(consulta));
  return (
    <PatientShell title="Entre na agenda" lead="Só para o nutricionista. Pacientes não precisam de senha." photo="prato">
      <SignInForm appointmentId={typeof consulta === "string" ? consulta : undefined} />
    </PatientShell>
  );
}
