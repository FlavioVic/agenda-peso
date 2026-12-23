import { list, number, text } from "./answers";
import type { Answers } from "./types";
import { ageFrom } from "./validation";

export interface Alert {
  title: string;
  detail: string;
}

export interface Insights {
  age: number | null;
  bmi: { value: number; label: string } | null;
  alerts: Alert[];
}

export const sentenceList = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} e ${items.at(-1)}` : (items[0] ?? "");

/** Faixas usuais da OMS para adultos e de 22 a 27 para pessoas idosas. */
export function classifyBmi(bmi: number, age: number, pregnant: boolean): string {
  if (!(age >= 18) || pregnant) return "sem classificação";
  if (age >= 60) return `${bmi <= 22 ? "baixo peso" : bmi < 27 ? "adequado" : "sobrepeso"} (idoso)`;
  if (bmi < 18.5) return "baixo peso";
  if (bmi < 25) return "eutrofia";
  return bmi < 30 ? "sobrepeso" : "obesidade";
}

const SEVERE_REACTIONS = ["Inchaço no rosto", "Falta de ar", "Desmaio"];

/**
 * Pontos de atenção calculados a partir das respostas.
 * São rascunhos de regra: precisam da validação de um nutricionista e não são diagnóstico.
 */
export function analyze(answers: Answers, today: Date): Insights {
  const age = ageFrom(text(answers, "birthDate"), today);
  const bmi = number(answers, "weight") / (number(answers, "height") / 100) ** 2;
  const conditions = list(answers, "conditions");
  const reactions = list(answers, "allergyReactions");
  const pregnancy = text(answers, "pregnancy");
  const medications = text(answers, "medications").toLowerCase();

  const alerts: Alert[] = [];
  const alertIf = (condition: boolean, title: string, detail: string) => {
    if (condition) alerts.push({ title, detail });
  };

  alertIf(age < 18, "Menor de 18 anos", "Precisa de responsável e de uma ficha própria para a idade.");
  const reported = `Relatou ${sentenceList(reactions).toLowerCase()}.`;
  const severe = SEVERE_REACTIONS.some((reaction) => reactions.includes(reaction));
  alertIf(
    text(answers, "allergy") === "Sim",
    `Alergia ou intolerância: ${text(answers, "allergyFoods")}`,
    severe
      ? `${reported} Pode ser grave: excluir do plano e confirmar acompanhamento médico.`
      : reactions.length
        ? reported
        : "Confirmar a reação.",
  );
  alertIf(text(answers, "allergy") === "Não sei", "Não sabe se tem alergia ou intolerância", "Investigar na conversa antes do plano.");
  alertIf(
    pregnancy === "Gestante" || pregnancy === "Amamentando",
    pregnancy,
    "As necessidades mudam. Evitar meta de emagrecimento sem avaliação específica.",
  );
  alertIf(conditions.includes("Rins"), "Doença renal", "Alinhar proteína, potássio, fósforo e líquidos com a equipe médica.");
  alertIf(
    conditions.includes("Diabetes") || /insulina|glibenclamida|gliclazida|glimepirida/.test(medications),
    "Diabetes ou remédio para glicose",
    "Verificar risco de hipoglicemia antes de mexer em horários e carboidratos.",
  );
  alertIf(conditions.includes("Doença celíaca"), "Doença celíaca", "Plano sem glúten e atenção à contaminação cruzada.");
  alertIf(conditions.includes("Cirurgia bariátrica"), "Cirurgia bariátrica", "Conferir suplementação e tolerância.");
  alertIf(
    /varfarina|marevan|coumadin/.test(medications),
    "Usa varfarina",
    "Manter constante o consumo de vitamina K e alinhar com o médico.",
  );
  alertIf(
    /levotiroxina|puran|euthyrox|synthroid/.test(medications),
    "Usa levotiroxina",
    "Conferir o intervalo até o café da manhã, o cálcio e o ferro.",
  );
  alertIf(/metformina|glifage/.test(medications), "Usa metformina", "Uso prolongado pode reduzir a vitamina B12. Ver exames.");
  alertIf(
    text(answers, "takesMedication") === "Sim" && !medications,
    "Usa remédio ou suplemento, mas não disse qual",
    "Perguntar nome, dose e horário.",
  );

  return {
    age: Number.isFinite(age) ? age : null,
    bmi: Number.isFinite(bmi) ? { value: bmi, label: classifyBmi(bmi, age, pregnancy === "Gestante") } : null,
    alerts,
  };
}
