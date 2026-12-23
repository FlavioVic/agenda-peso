"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { type ContactErrors, contactErrors, patientContact } from "@/domain/patient";
import { bookAppointment, type Failure } from "@/server/appointments";
import { withinLimit } from "@/server/rate-limit";
import { clientAddress, startPatientSession } from "@/server/session";

const bookingInput = z.object({
  serviceId: z.string(),
  mode: z.enum(["presencial", "online"]),
  day: z.string(),
  start: z.number().int(),
});

export type BookingResult = { reason: Failure | "rate_limited" | "invalid"; errors?: ContactErrors };

export async function book(rawBooking: z.input<typeof bookingInput>, rawContact: unknown): Promise<BookingResult> {
  const booking = bookingInput.safeParse(rawBooking);
  if (!booking.success) return { reason: "invalid" };
  const contact = patientContact.safeParse(rawContact);
  if (!contact.success) return { reason: "invalid", errors: contactErrors(contact.error) };
  if (!(await withinLimit(`book:${await clientAddress()}`, { max: 10, windowSeconds: 3600 }))) return { reason: "rate_limited" };

  const result = await bookAppointment({ ...booking.data, patient: { ...contact.data, email: null } }, "patient");
  if (!result.ok) return { reason: result.reason };
  await startPatientSession(result.value.id);
  redirect("/consulta/anamnese?marcada=1");
}
