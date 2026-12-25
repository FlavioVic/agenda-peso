import type { BookingInput } from "@/application/contracts";
import type { Answers } from "@/domain/intake/types";
import type { Clinic, EarlierPatient } from "./clinic";

/** Quem já tinha consulta quando a história começa. Só gente inventada. */
export const ANA = { name: "Ana Souza", phone: "11912345678", lastDigits: "5678" };
export const BRUNO = { name: "Bruno Teixeira", phone: "11987654321" };

type Visit = Pick<BookingInput, "day" | "start"> & Partial<Pick<BookingInput, "kind" | "mode">>;

/** Terça, 3 de setembro, às 10h30. */
export const TUESDAY: Visit = { day: "2030-09-03", start: 10 * 60 + 30 };
/** Quinta, 12 de setembro, às 14h. */
export const NEXT_WEEK: Visit = { day: "2030-09-12", start: 14 * 60 };

export const anaBooked = (clinic: Clinic, visit: Visit) => booked(clinic, ANA, visit);

export function booked(clinic: Clinic, { name, phone }: { name: string; phone: string }, visit: Visit) {
  return clinic.book({ kind: "first", mode: "in_person", ...visit, name, phone });
}

const ANSWERS: Answers = {
  goals: ["eat_better"],
  birthDate: "1990-03-12",
  sexAtBirth: "female",
  pregnancy: "none",
  takesMedication: "no",
  allergy: "yes",
  allergyFoods: ["peanut"],
  allergyReactions: ["breathing"],
  lunch: "Arroz, feijão e couve",
};

/** Ana já respondeu e mandou, do próprio celular. */
export async function sentAnswers(patient: EarlierPatient) {
  const intake = await patient.intake();
  if (!intake.ok) throw new Error(`A anamnese não abriu: ${intake.error}`);
  await patient.acceptConsent(intake.value.consent.version);
  const sent = await patient.submitIntake({ answers: ANSWERS, revision: intake.value.revision });
  if (!sent.ok) throw new Error(`As respostas não foram: ${sent.error}`);
}
