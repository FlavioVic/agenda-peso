import type { Evidence } from "./evidence";
import type { ReportTopic } from "./types";

interface Topic {
  id: string;
  text: string;
  when: (evidence: Evidence) => boolean;
}

/** O que a anamnese deixou em aberto. Só existe quando a condição vale, e o primeiro é o que mais pode machucar. */
const OPEN: Topic[] = [
  {
    id: "allergy_reaction",
    text: "O que sente quando come o que faz mal",
    when: ({ has, filled }) =>
      has("allergy", "yes") && (!filled("allergyReactions") || has("allergyReactions", "unsure")),
  },
  {
    id: "allergy_unknown",
    text: "Qual comida parece fazer mal e o que acontece",
    when: ({ has }) => has("allergy", "unsure"),
  },
  {
    id: "medication_names",
    text: "Nome, dose e horário dos remédios",
    when: ({ has, filled }) => has("takesMedication", "yes") && !filled("medications"),
  },
  {
    id: "diabetes_medication",
    text: "Como trata o diabetes",
    when: ({ has, takes }) => has("conditions", "diabetes") && !takes("hypoglycemic", "metformin", "glp1"),
  },
  {
    id: "sex_or_pregnancy",
    text: "Sexo ao nascer ou gestação, que a pessoa preferiu conversar",
    when: ({ has }) => has("sexAtBirth", "discuss") || has("pregnancy", "unsure"),
  },
  {
    id: "measures",
    text: "Peso e altura, se a pessoa quiser",
    when: ({ context, filled }) => context.mode === "online" && !filled("weight", "height"),
  },
  {
    id: "conditions",
    text: "Problemas de saúde: não respondeu",
    when: ({ filled }) => !filled("conditions"),
  },
  {
    id: "day",
    text: "Um dia comum: faltou contar uma parte",
    when: ({ filled }) => !filled("morning", "lunch", "afternoon", "evening"),
  },
];

/** Nenhuma tela pergunta, então nenhuma resposta resolve. */
const neverAsked = () => true;

/** Os assuntos de toda consulta. A condição diz se há motivo para subir. */
const STANDING: Topic[] = [
  { id: "weight_change", text: "Mudança de peso sem querer nos últimos meses", when: neverAsked },
  { id: "gut", text: "Sangue nas fezes, dor ou mudança no intestino", when: neverAsked },
  {
    id: "food_body",
    text: "Relação com a comida e com o corpo",
    when: ({ has, hasLowWeight }) =>
      has("conditions", "food_distress") ||
      has("goals", "food_peace") ||
      has("obstacles", "anxiety") ||
      has("eatingPattern", "fasting") ||
      hasLowWeight,
  },
  {
    id: "labs",
    text: "Exames recentes",
    when: ({ has }) =>
      has("goals", "improve_labs") ||
      has(
        "conditions",
        "diabetes",
        "prediabetes",
        "high_cholesterol",
        "kidney",
        "liver",
        "anemia",
        "thyroid",
        "bariatric",
      ),
  },
  {
    id: "routine",
    text: "Horários, quem cozinha e onde come",
    when: ({ has }) => has("obstacles", "no_time", "irregular_hours", "no_cooking", "eating_out"),
  },
  {
    id: "food_access",
    text: "Se já faltou comida em casa por falta de dinheiro",
    when: ({ has }) => has("obstacles", "money"),
  },
  {
    id: "drinks",
    text: "Água, café, álcool e cigarro",
    when: ({ has }) => has("sleep", "fair", "poor") || has("conditions", "reflux", "liver"),
  },
  { id: "family", text: "Doenças na família", when: ({ filled }) => !filled("conditions") },
];

export function topicsFor(evidence: Evidence): ReportTopic[] {
  const read = (topics: Topic[]) => topics.map(({ id, text, when }) => ({ id, text, raised: when(evidence) }));
  const open = read(OPEN).filter(({ raised }) => raised);
  const standing = read(STANDING);
  return [...open, ...standing.filter(({ raised }) => raised), ...standing.filter(({ raised }) => !raised)];
}
