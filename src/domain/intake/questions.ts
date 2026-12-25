import type { Facts } from "./facts";
import type { FieldId } from "./fields";
import type { IntakeContext, ScreenId } from "./types";

export interface Question {
  id: FieldId;
  /** Sem isto, a pergunta sempre aparece. Só olha para perguntas anteriores. */
  when?: (facts: Facts) => boolean;
  required?: (facts: Facts) => boolean;
  /** Segundo passo da mesma tela. Só `allergy` tem: primeiro a comida, depois o que a pessoa sente. */
  step?: 2;
}

export interface Screen {
  id: ScreenId;
  /** Pode ficar para a consulta. */
  optional: boolean;
  when?: (context: IntakeContext) => boolean;
  questions: Question[];
}

const always = () => true;
const isBetween = (age: number | null, min: number, max: number) => age !== null && min <= age && age <= max;
const mayReact = ({ has }: Facts) => has("allergy", "yes", "unsure");
const isAllergic = ({ has }: Facts) => has("allergy", "yes");

/** As telas, na ordem do contrato. O aceite não é uma resposta: vai por `acceptConsent`. */
export const SCREENS: readonly Screen[] = [
  { id: "consent", optional: false, questions: [] },
  {
    id: "goals",
    optional: false,
    questions: [
      { id: "goals", required: always },
      { id: "otherGoal", when: ({ has }) => has("goals", "other") },
    ],
  },
  {
    id: "birth",
    optional: false,
    questions: [
      { id: "birthDate", required: always },
      { id: "guardianName", when: ({ age }) => isBetween(age, 0, 17), required: always },
      { id: "sexAtBirth", required: always },
      { id: "pregnancy", when: ({ age, has }) => has("sexAtBirth", "female") && isBetween(age, 12, 55) },
    ],
  },
  { id: "obstacles", optional: true, questions: [{ id: "obstacles" }] },
  {
    id: "measures",
    optional: true,
    // No presencial há balança, e o número de cabeça seria chute.
    when: ({ mode }) => mode === "online",
    questions: [{ id: "weight" }, { id: "height" }],
  },
  {
    id: "conditions",
    optional: true,
    questions: [
      { id: "conditions" },
      { id: "conditionDetails", when: ({ filled, has }) => filled("conditions") && !has("conditions", "none") },
    ],
  },
  {
    id: "medication",
    optional: false,
    questions: [
      { id: "takesMedication", required: always },
      // Opcional para ninguém travar por não lembrar o nome.
      { id: "medications", when: ({ has }) => has("takesMedication", "yes") },
    ],
  },
  {
    id: "allergy",
    optional: false,
    questions: [
      { id: "allergy", required: always },
      { id: "allergyFoods", when: mayReact, required: isAllergic },
      { id: "otherAllergyFood", when: ({ has }) => has("allergyFoods", "other"), required: isAllergic },
      { id: "allergyReactions", when: mayReact, step: 2 },
    ],
  },
  {
    id: "pattern",
    optional: true,
    questions: [{ id: "eatingPattern" }, { id: "dislikes", when: ({ has }) => !has("eatingPattern", "everything") }],
  },
  {
    id: "activity",
    optional: true,
    questions: [{ id: "exercises" }, { id: "activities", when: ({ has }) => has("exercises", "yes") }],
  },
  {
    id: "day",
    optional: true,
    questions: [{ id: "morning" }, { id: "lunch" }, { id: "afternoon" }, { id: "evening" }],
  },
  { id: "sleep", optional: true, questions: [{ id: "sleep" }] },
  { id: "message", optional: true, questions: [{ id: "message" }] },
];
