import type { Answers, IntakeContext } from "@/domain/intake/types";

export const inPerson: IntakeContext = { mode: "in_person", today: "2026-12-23" };
export const online: IntakeContext = { mode: "online", today: "2026-12-23" };

/** Só as obrigatórias. */
export const minimal: Answers = {
  goals: ["eat_better"],
  birthDate: "1985-09-03",
  sexAtBirth: "male",
  takesMedication: "no",
  allergy: "no",
};

export const answersWith = (change: Answers): Answers => ({ ...minimal, ...change });
export const letters = (amount: number) => "a".repeat(amount);
