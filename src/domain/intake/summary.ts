import { entries, formatNumber, list, record, text } from "./answers";
import { analyze, headline } from "./insights";
import { FREQUENCIES, MEALS, STAPLE_FOODS, STEPS, ULTRA_PROCESSED_FOODS } from "./questions";
import type { Answers, Field, Meal } from "./types";
import { ageFrom, isVisible } from "./validation";

function displayValue(field: Field, answers: Answers, today: Date): string {
  if (field.kind === "entries") {
    return entries(answers, field.id)
      .map((item) => [item.name, item.detail].filter(Boolean).join(": "))
      .join("\n");
  }
  if (field.kind === "multiple") return list(answers, field.id).join(", ");
  const value = text(answers, field.id);
  if (!value) return "";
  if (field.kind === "scale") return `${value} de 10`;
  if (field.kind === "number") return `${value} ${field.unit}`;
  if (field.kind === "date") return `${value} (${ageFrom(value, today)} anos)`;
  return value;
}

/** Nome, recordatório e frequência têm lugar próprio na tela de resumo. */
const listed = (field: Field) => field.id !== "name" && field.kind !== "meals" && field.kind !== "frequency";

export function summarySections(answers: Answers, today: Date) {
  return STEPS.map((step) => {
    const rows = step.screens
      .flatMap((screen) => screen.fields)
      .filter((field) => listed(field) && isVisible(field, answers))
      .map((field) => ({ label: field.short, value: displayValue(field, answers, today) }));
    return {
      title: step.title,
      answered: rows.filter((row) => row.value),
      unanswered: rows.filter((row) => !row.value).map((row) => row.label),
    };
  });
}

export function mealRows(answers: Answers) {
  const meals = record<Meal>(answers, "yesterday");
  return MEALS.map(({ id, label }) => ({ label, ...meals[id] }));
}

export function frequencyRows(answers: Answers, group: "staple" | "ultraProcessed") {
  const [foods, id] = group === "staple" ? [STAPLE_FOODS, "stapleFrequency"] : [ULTRA_PROCESSED_FOODS, "ultraProcessedFrequency"];
  const values = record<string>(answers, id);
  return foods.map((food) => {
    const value = values[food.id];
    const level = value === undefined ? null : Number(value);
    const name = level === null ? "sem resposta" : FREQUENCIES[level]!;
    return { label: food.label, level, text: /\d/.test(name) ? `${name} dias` : name };
  });
}

/** Versão em texto puro, para colar no prontuário. */
export function plainText(answers: Answers, today: Date): string {
  const insights = analyze(answers, today);
  const oneLine = (value: string) => value.replace(/\n/g, "; ");
  const meals = mealRows(answers).map((meal) => {
    if (meal.eaten !== "Fiz") return `- ${meal.label}: ${meal.eaten ? "não fez" : "sem resposta"}`;
    return `- ${meal.label}: ${[meal.time, meal.place, oneLine(meal.food ?? "")].filter(Boolean).join(" | ")}`;
  });
  const frequency = [...frequencyRows(answers, "staple"), ...frequencyRows(answers, "ultraProcessed")];
  return [
    `ANAMNESE NUTRICIONAL: ${text(answers, "name")}`,
    headline(answers, insights.age),
    insights.bmi && `IMC ${formatNumber(insights.bmi.value)} (${insights.bmi.label}), medidas relatadas`,
    "\nPONTOS DE ATENÇÃO (automáticos, não são diagnóstico)",
    ...insights.alerts.map((alert) => `- ${alert.title}. ${alert.detail}`),
    "\nPARA APROFUNDAR",
    ...insights.questions.map((question) => `- ${question}`),
    "\nONTEM",
    ...meals,
    "\nDIAS POR SEMANA",
    ...frequency.map((row) => `- ${row.label}: ${row.text}`),
    ...summarySections(answers, today).flatMap((section) => [
      `\n${section.title.toUpperCase()}`,
      ...section.answered.map((row) => `- ${row.label}: ${oneLine(row.value)}`),
      section.unanswered.length > 0 && `- Sem resposta: ${section.unanswered.join(", ")}`,
    ]),
  ]
    .filter((line) => typeof line === "string")
    .join("\n");
}
