import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PatientShell } from "@/components/patient-shell";
import { isProfessional } from "@/server/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Entrar" };

export default async function SignInPage() {
  if (await isProfessional()) redirect("/agenda");
  return (
    <PatientShell title="Agenda do consultório" lead="Área do nutricionista. Pacientes não precisam de senha." fruit="cacau">
      <SignInForm demoPassword={process.env.DEMO_MODE === "true" ? process.env.DEMO_PASSWORD : undefined} />
    </PatientShell>
  );
}
