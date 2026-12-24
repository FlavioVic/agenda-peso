import type { IntakeDocumentInput } from "@/application/ports";
import { FIELDS } from "@/domain/intake/fields";
import { buildReport } from "@/domain/intake/report";
import type { Answers } from "@/domain/intake/types";
import type { Slot } from "@/domain/scheduling/types";
import { complete, completeOnline } from "../intake/examples";
import { minimal } from "../intake/sample";

interface Sample extends Partial<Omit<IntakeDocumentInput, "report">> {
  patientName: string;
  answers: Answers;
  first?: Answers;
}

const SLOT: Slot = { day: "2027-01-12", start: 630 };

function sample({ answers, first, ...visit }: Sample): IntakeDocumentInput {
  const { mode = "in_person", kind = "first", day = SLOT.day, start = SLOT.start, patientName } = visit;
  const sent = { version: first ? 2 : 1, answers, submittedAt: "2027-01-05T00:14:00.000Z" };
  return { patientName, kind, mode, day, start, report: buildReport(sent, first ?? answers, { mode, today: day }) };
}

const filler = "Como em pé, no balcão da padaria, e quase sempre esqueço de levar a fruta que separei na véspera. ";
const upTo = (limit: number) =>
  filler
    .repeat(Math.ceil(limit / filler.length))
    .slice(0, limit)
    .trimEnd();

const teenager: Answers = {
  goals: ["eat_better", "sports"],
  birthDate: "2010-08-07",
  guardianName: "Regina Moura Tavares",
  sexAtBirth: "female",
  pregnancy: "none",
  obstacles: ["off_hour_hunger", "sweets"],
  conditions: ["none"],
  takesMedication: "no",
  allergy: "yes",
  allergyFoods: ["milk"],
  allergyReactions: ["diarrhea", "bloating"],
  eatingPattern: ["everything"],
  dislikes: "Berinjela",
  exercises: "yes",
  activities: "Vôlei na escola, 3 vezes por semana",
  morning: "Nada antes da aula",
  lunch: "Comida de casa: arroz, feijão, bife e batata",
  afternoon: "Salgado na cantina",
  evening: "Janta com a família",
  sleep: "fair",
  message: "Minha mãe vai comigo.",
};

const pregnant: Answers = {
  goals: ["eat_better", "health"],
  birthDate: "1995-05-13",
  sexAtBirth: "female",
  pregnancy: "pregnant",
  obstacles: ["off_hour_hunger"],
  weight: "64.5",
  height: "161",
  conditions: ["anemia"],
  takesMedication: "yes",
  medications: "Ácido fólico",
  allergy: "no",
  eatingPattern: ["vegetarian"],
  exercises: "yes",
  activities: "Ioga, uma vez por semana",
  morning: "Tapioca com queijo e suco de laranja",
  lunch: "Arroz, feijão, abóbora e ovo",
  afternoon: "Banana com pasta de amendoim",
  evening: "Pouca coisa, por causa do enjoo",
  sleep: "fair",
  message: "Estou com 14 semanas.",
};

const everyOption = (id: keyof typeof FIELDS) => {
  const field = FIELDS[id];
  if (!("options" in field)) return [];
  return Object.keys(field.options).filter((option) => !("exclusive" in field) || option !== field.exclusive);
};

/** Tudo marcado e todo texto no limite do campo. */
const longest: Answers = {
  goals: everyOption("goals"),
  otherGoal: upTo(120),
  birthDate: "1992-04-18",
  sexAtBirth: "female",
  pregnancy: "unsure",
  obstacles: everyOption("obstacles"),
  weight: "102.4",
  height: "163",
  conditions: everyOption("conditions"),
  conditionDetails: upTo(500),
  takesMedication: "yes",
  medications: `Glargina 20 UI\nMarevan 5 mg\nPuran T4 50 mcg\n${upTo(940)}`,
  allergy: "yes",
  allergyFoods: everyOption("allergyFoods"),
  otherAllergyFood: upTo(120),
  allergyReactions: everyOption("allergyReactions"),
  eatingPattern: ["vegetarian", "vegan", "low_carb", "fasting", "religious"],
  dislikes: upTo(300),
  exercises: "yes",
  activities: upTo(300),
  morning: upTo(1000),
  lunch: upTo(1000),
  afternoon: upTo(1000),
  evening: upTo(1000),
  sleep: "poor",
  message: upTo(1000),
};

export const samples = {
  completa: sample({ patientName: "Tainá Moraes", mode: "online", answers: completeOnline }),
  minima: sample({ patientName: "Hugo Prates", answers: minimal }),
  retorno: sample({ patientName: "Joel Antunes Ribeiro", kind: "return", start: 540, answers: complete }),
  menor: sample({ patientName: "Cecília Moura Tavares", start: 960, answers: teenager }),
  corrigida: sample({
    patientName: "Priscila Andrade",
    mode: "online",
    start: 480,
    first: pregnant,
    answers: {
      ...pregnant,
      medications: "Ácido fólico\nSulfato ferroso 40 mg, começou esta semana",
      allergy: "unsure",
      allergyFoods: ["egg"],
      allergyReactions: ["vomiting"],
      lunch: "Arroz, feijão, abóbora e grão-de-bico",
    },
  }),
  "so-condicoes": sample({
    patientName: "Marlene Souto",
    answers: { ...minimal, birthDate: "1955-06-02", sexAtBirth: "female", conditions: ["hypertension", "kidney"] },
  }),
  "sem-atencao": sample({
    patientName: "Rafael Quintela",
    mode: "online",
    start: 1050,
    answers: {
      goals: ["gain_muscle", "sports"],
      birthDate: "1999-02-11",
      sexAtBirth: "male",
      obstacles: ["no_cooking"],
      weight: "66.5",
      height: "178",
      conditions: ["none"],
      takesMedication: "yes",
      medications: "Creatina 3 g por dia",
      allergy: "no",
      eatingPattern: ["everything"],
      exercises: "yes",
      activities: "Musculação 4 vezes e futebol no sábado",
      morning: "Vitamina de banana com aveia",
      lunch: "Prato feito perto da faculdade",
      afternoon: "Sanduíche de frango antes do treino",
      evening: "Macarrão ou arroz com carne",
      sleep: "good",
    },
  }),
  "textos-longos": sample({
    patientName: "Maria Aparecida dos Santos Albuquerque de Vasconcelos Figueiredo",
    mode: "online",
    start: 1140,
    answers: longest,
  }),
} satisfies Record<string, IntakeDocumentInput>;
