import { formatNumber, text } from "./answers";
import { analyze, sentenceList } from "./insights";
import { CONSULTATION_TOPICS, FIELDS } from "./questions";
import type { Answers } from "./types";
import { isVisible } from "./validation";

export const UNANSWERED = "Não respondeu";

export interface ReportRow {
  label: string;
  /** Vazio quando a pessoa não respondeu. */
  value: string;
}

const lowerFirst = (value: string) => value.charAt(0).toLowerCase() + value.slice(1);

function displayValue(answers: Answers, id: string): string {
  const value = answers[id];
  return Array.isArray(value) ? sentenceList(value.map((item, index) => (index ? lowerFirst(item) : item))) : text(answers, id);
}

/** Perguntas de sim ou não em que vale ler direto o detalhe que o "Sim" abre. */
const DETAILED_BY: Record<string, string> = { takesMedication: "medications", allergy: "allergyFoods", exercises: "activities" };

const SECTIONS = [
  { title: "Objetivo", ids: ["goals", "otherGoal", "obstacles", "message"] },
  {
    title: "Saúde",
    ids: ["conditions", "conditionDetails", "pregnancy", "takesMedication", "allergy", "allergyReactions"],
  },
  { title: "Rotina", ids: ["eatingPattern", "dislikes", "exercises"] },
  { title: "Um dia comum", ids: ["morning", "lunch", "afternoon", "evening"] },
];

/** Respostas na ordem em que o nutricionista lê, na tela e no PDF. */
export function reportSections(answers: Answers): { title: string; rows: ReportRow[] }[] {
  return SECTIONS.map(({ title, ids }) => ({
    title,
    rows: ids
      .map((id) => FIELDS.find((field) => field.id === id)!)
      .filter((field) => isVisible(field, answers))
      .map((field) => ({
        label: field.short,
        value: displayValue(answers, DETAILED_BY[field.id] ?? "") || displayValue(answers, field.id),
      }))
      .filter((row) => row.value || row.label !== "Recado"),
  }));
}

/** Os números e estados que se quer ver primeiro. */
export function keyFigures(answers: Answers, today: Date): ReportRow[] {
  const { bmi } = analyze(answers, today);
  const measure = (id: string, unit: string) => (text(answers, id) ? `${text(answers, id)} ${unit}` : "");
  return [
    { label: "Peso", value: measure("weight", "kg") },
    { label: "Altura", value: measure("height", "cm") },
    { label: bmi ? `IMC, ${bmi.label}` : "IMC", value: bmi ? formatNumber(bmi.value) : "" },
    { label: "Intestino", value: text(answers, "bowel") },
    { label: "Sono", value: text(answers, "sleep") },
  ];
}

/** Ex.: "34 anos, feminino" */
export const identity = (answers: Answers, today: Date) => {
  const { age } = analyze(answers, today);
  return [age !== null && `${age} anos`, lowerFirst(text(answers, "sexAtBirth"))].filter(Boolean).join(", ");
};

/** Versão em texto puro, para colar no prontuário. */
export function plainText(name: string, answers: Answers, today: Date): string {
  const { alerts } = analyze(answers, today);
  const row = ({ label, value }: ReportRow) => `- ${label}: ${value.replace(/\n/g, "; ") || UNANSWERED.toLowerCase()}`;
  const section = (title: string, lines: string[]) => ["", title.toUpperCase(), ...lines];
  return [
    `ANAMNESE NUTRICIONAL: ${name}`,
    identity(answers, today),
    ...keyFigures(answers, today).map(row),
    ...(alerts.length
      ? section(
          "Atenção (automático, não é diagnóstico)",
          alerts.map((alert) => `- ${alert.title}. ${alert.detail}`),
        )
      : []),
    ...reportSections(answers).flatMap(({ title, rows }) => section(title, rows.map(row))),
    ...section(
      "Perguntar na consulta",
      CONSULTATION_TOPICS.map((topic) => `- ${topic}`),
    ),
  ].join("\n");
}
