import { eq } from "drizzle-orm";
import { FIELDS } from "@/domain/intake/questions";
import type { Answers } from "@/domain/intake/types";
import { parseAnswers } from "@/domain/intake/validation";
import { todayAsDate } from "@/domain/scheduling/time";
import { decrypt, encrypt } from "./crypto";
import { db } from "./db/client";
import { findAppointment } from "./db/queries";
import { intakes } from "./db/schema";

/** Mude ao alterar o texto do termo, para saber com qual versão cada paciente concordou. */
export const CONSENT_VERSION = "rascunho-2026-12";

export type SubmitResult =
  { ok: true } | { ok: false; reason: "consent" | "unavailable" | "already_submitted" } | { ok: false; reason: "invalid"; fieldId: string };

export async function submitIntake(
  appointmentId: string,
  input: { answers: unknown; consent: boolean },
  now = new Date(),
): Promise<SubmitResult> {
  if (!input.consent) return { ok: false, reason: "consent" };
  const appointment = await findAppointment(db(), { id: appointmentId });
  if (!appointment || appointment.status !== "confirmed") return { ok: false, reason: "unavailable" };

  const parsed = parseAnswers(input.answers, todayAsDate(now));
  if (!parsed.ok) {
    const fieldId = FIELDS.find((field) => field.id in parsed.errors)!.id;
    return { ok: false, reason: "invalid", fieldId };
  }
  const saved = await db()
    .insert(intakes)
    .values({
      appointmentId,
      encryptedAnswers: encrypt(JSON.stringify(parsed.answers), appointmentId),
      consentVersion: CONSENT_VERSION,
      submittedAt: now,
    })
    .onConflictDoNothing()
    .returning({ id: intakes.appointmentId });
  return saved.length ? { ok: true } : { ok: false, reason: "already_submitted" };
}

export async function readIntake(appointmentId: string): Promise<{ answers: Answers; submittedAt: Date } | null> {
  const [row] = await db().select().from(intakes).where(eq(intakes.appointmentId, appointmentId));
  if (!row) return null;
  return { answers: JSON.parse(decrypt(row.encryptedAnswers, appointmentId)) as Answers, submittedAt: row.submittedAt };
}
