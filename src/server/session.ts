import "server-only";
import { jwtVerify, SignJWT } from "jose";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db/client";
import { type AppointmentView, findAppointment } from "./db/queries";
import { env } from "./env";

/** O nutricionista entra com senha. O paciente só abre a própria consulta, por um cookie curto. */
const SESSIONS = {
  professional: { cookie: "agenda_peso_equipe", hours: 12 },
  patient: { cookie: "agenda_peso_consulta", hours: 2 },
} as const;

type Audience = keyof typeof SESSIONS;

const secret = () => new TextEncoder().encode(env("SESSION_SECRET"));

async function startSession(audience: Audience, subject: string) {
  const { cookie, hours } = SESSIONS[audience];
  const token = await new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(subject)
    .setAudience(audience)
    .setExpirationTime(`${hours}h`)
    .sign(secret());
  (await cookies()).set(cookie, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: hours * 3600,
    path: "/",
  });
}

async function readSession(audience: Audience): Promise<string | null> {
  const token = (await cookies()).get(SESSIONS[audience].cookie)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience, algorithms: ["HS256"] });
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

async function endSession(audience: Audience) {
  (await cookies()).delete(SESSIONS[audience].cookie);
}

export const startProfessionalSession = () => startSession("professional", "professional");
export const endProfessionalSession = () => endSession("professional");
export const startPatientSession = (appointmentId: string) => startSession("patient", appointmentId);
export const endPatientSession = () => endSession("patient");

export const isProfessional = async () => (await readSession("professional")) !== null;

/** Chame em toda página e ação da agenda: o layout sozinho não protege uma ação. */
export async function requireProfessional() {
  if (!(await isProfessional())) redirect("/entrar");
}

export const currentAppointment = cache(async (): Promise<AppointmentView | null> => {
  const id = await readSession("patient");
  return id ? findAppointment(db(), { id }) : null;
});

export async function requireAppointment(): Promise<AppointmentView> {
  return (await currentAppointment()) ?? redirect("/consulta");
}

/**
 * Endereço visto pelo proxy à frente do servidor: o último da lista. Os anteriores vêm do próprio
 * cliente e podem ser inventados para escapar do limite de tentativas.
 */
export async function clientAddress() {
  return (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local";
}
