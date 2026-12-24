import { type BmiBand, bmiOf, classifyBmi } from "./bmi";
import { type Facts, factsFrom } from "./facts";
import { type MedicationClass, mentions } from "./medication";
import type { Answers, IntakeContext } from "./types";

/** O que as regras de atenção e os assuntos da consulta podem olhar, além das respostas em si. */
export interface Evidence extends Facts {
  answers: Answers;
  context: IntakeContext;
  bmi: number | null;
  /** Nula sem IMC, antes dos 20 anos e na gestação. */
  band: BmiBand | null;
  hasLowWeight: boolean;
  takes(...medications: MedicationClass[]): boolean;
}

export function evidenceFrom(answers: Answers, context: IntakeContext): Evidence {
  const facts = factsFrom(answers, context.today);
  const { age, has } = facts;
  const isPregnant = has("pregnancy", "pregnant");
  const bmi = bmiOf(answers);
  const band = bmi === null ? null : classifyBmi(bmi, age, isPregnant);
  // Aos 18 e 19 anos ainda não há faixa de adulto, mas 18,5 já é magreza: sem isto, ninguém seria avisado.
  const isYoungAndThin = bmi !== null && bmi < 18.5 && (age === 18 || age === 19) && !isPregnant;
  return {
    ...facts,
    answers,
    context,
    bmi,
    band,
    hasLowWeight: band === "low" || isYoungAndThin,
    takes: (...medications) => medications.some((item) => mentions(String(answers.medications ?? ""), item)),
  };
}
