import { entries, formatNumber, list, number, text } from "./answers";
import { FOOD_RELATIONSHIP, NONE_OF_CONDITIONS } from "./questions";
import type { Answers } from "./types";
import { ageFrom } from "./validation";

export interface Alert {
  title: string;
  detail: string;
}

export interface Insights {
  age: number | null;
  bmi: { value: number; label: string } | null;
  sleepHours: number | null;
  waterLiters: number | null;
  alerts: Alert[];
  questions: string[];
}

const lower = (value: string) => value.charAt(0).toLowerCase() + value.slice(1);
export const sentenceList = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} e ${items.at(-1)}` : (items[0] ?? "");
const quoteList = (items: string[]) => sentenceList(items.map(lower));

const orNull = (value: number) => (Number.isFinite(value) ? value : null);

/** Faixas usuais da OMS para adultos e de 22 a 27 para pessoas idosas. */
export function classifyBmi(bmi: number, age: number, pregnant: boolean): string {
  if (!(age >= 18) || pregnant) return "sem classificação";
  if (age >= 60) return `${bmi <= 22 ? "baixo peso" : bmi < 27 ? "adequado" : "sobrepeso"} (idoso)`;
  if (bmi < 18.5) return "baixo peso";
  if (bmi < 25) return "eutrofia";
  return bmi < 30 ? "sobrepeso" : "obesidade";
}

export function sleepHours(bedtime: string, wakeTime: string): number {
  const toHours = (time: string) => (/^\d{2}:\d{2}$/.test(time) ? Number(time.slice(0, 2)) + Number(time.slice(3)) / 60 : NaN);
  return (toHours(wakeTime) - toHours(bedtime) + 24) % 24;
}

const SEVERE_REACTIONS = ["Inchaço na boca ou no rosto", "Falta de ar", "Desmaio"];

/**
 * Pontos de atenção e perguntas para a consulta, calculados a partir das respostas.
 * São rascunhos de regra: precisam da validação de um nutricionista e não são diagnóstico.
 */
export function analyze(answers: Answers, today: Date): Insights {
  const age = ageFrom(text(answers, "birthDate"), today);
  const weight = number(answers, "weight");
  const height = number(answers, "height");
  const bmi = weight / (height / 100) ** 2;
  const sleep = sleepHours(text(answers, "bedtime"), text(answers, "wakeTime"));
  const conditions = list(answers, "conditions");
  const reactions = list(answers, "allergyReactions");
  const relationship = list(answers, "foodRelationship");
  const symptoms = list(answers, "digestiveSymptoms");
  const pregnancy = text(answers, "pregnancy");
  const allergy = text(answers, "allergy");
  const medications = entries(answers, "medications");
  const substances = [...medications, ...entries(answers, "supplements")]
    .map((item) => item.name ?? "")
    .join(" ")
    .toLowerCase();

  const alerts: Alert[] = [];
  const alertIf = (condition: boolean, title: string, detail: string) => {
    if (condition) alerts.push({ title, detail });
  };

  alertIf(age < 18, "Menor de 18 anos", "Precisa de responsável e de uma ficha própria para a idade.");
  if (allergy && allergy !== "Não") {
    const severe = SEVERE_REACTIONS.some((reaction) => reactions.includes(reaction));
    alertIf(
      true,
      `${allergy === "Sim" ? "Alergia a" : "Suspeita de alergia a"} ${lower(text(answers, "allergyFoods") || "alimento não informado")}`,
      severe
        ? `Reação relatada: ${quoteList(reactions)}. Pode ser grave: confirme se há acompanhamento médico e exclua do plano.`
        : "Confirme o diagnóstico e a reação antes de montar o plano.",
    );
  }
  alertIf(
    pregnancy === "Gestante" || pregnancy === "Amamentando",
    pregnancy === "Gestante" ? "Gestação" : "Amamentação",
    "As necessidades mudam. Evite metas de emagrecimento sem avaliação específica.",
  );
  alertIf(text(answers, "bloodInStool") === "Sim", "Sangue nas fezes", "Orientar avaliação médica.");
  alertIf(
    [FOOD_RELATIONSHIP.binge, FOOD_RELATIONSHIP.fasting, FOOD_RELATIONSHIP.purging].some((item) => relationship.includes(item)),
    "Relação com a comida pede cuidado",
    `Relatou: ${quoteList(relationship)}. Converse sem foco em peso e considere encaminhar para saúde mental.`,
  );

  // Percentual sobre o peso de antes da perda; corte de 5% em 6 meses, como no critério GLIM.
  const lostKg = number(answers, "weightChangeKg");
  const lostPercent = (lostKg / (weight + lostKg)) * 100;
  alertIf(
    text(answers, "weightChange") === "Emagreci" && text(answers, "weightChangeIntended") !== "Sim" && lostPercent > 5,
    "Perda de peso sem intenção clara",
    `Cerca de ${formatNumber(lostPercent)}% em 6 meses. Investigar causa e risco de desnutrição.`,
  );
  alertIf(conditions.includes("Doença renal"), "Doença renal", "Alinhar proteína, potássio, fósforo e líquidos com a equipe médica.");
  alertIf(
    conditions.includes("Diabetes") || /insulina|glibenclamida|gliclazida|glimepirida/.test(substances),
    "Diabetes ou remédio para glicose",
    "Verificar risco de hipoglicemia antes de mexer em horários e carboidratos.",
  );
  alertIf(conditions.includes("Doença celíaca"), "Doença celíaca", "Plano sem glúten e atenção à contaminação cruzada.");
  alertIf(
    /bari[aá]trica|bypass|sleeve/i.test(text(answers, "surgeryDetails")),
    "Cirurgia bariátrica",
    "Conferir suplementação e tolerância.",
  );
  alertIf(
    /varfarina|marevan|coumadin/.test(substances),
    "Usa varfarina",
    "Manter constante o consumo de vitamina K e alinhar com o médico.",
  );
  alertIf(
    /levotiroxina|puran|euthyrox|synthroid/.test(substances),
    "Usa levotiroxina",
    "Conferir o intervalo entre o remédio e o café da manhã, o café, o cálcio e o ferro.",
  );
  alertIf(/metformina|glifage/.test(substances), "Usa metformina", "Uso prolongado pode reduzir a vitamina B12. Ver exames.");
  alertIf(
    symptoms.includes("Dificuldade para engolir") || symptoms.includes("Vômito"),
    "Sintoma digestivo que pede avaliação",
    `Relatou: ${quoteList(symptoms)}.`,
  );
  alertIf(
    text(answers, "foodInsecurity") === "Sim",
    "Falta de dinheiro para comida",
    "Adaptar o plano ao orçamento e verificar apoio social.",
  );

  const questions = ["Refazer com a pessoa o dia de ontem, conferindo porções. Repetir em outro dia: um só não mostra o hábito."];
  const askIf = (condition: boolean, question: string) => {
    if (condition) questions.push(question);
  };
  const bristol = text(answers, "bristol");
  askIf(
    text(answers, "takesMedication") === "Sim" && !medications.some((item) => item.name),
    "Usa remédio, mas não disse qual. Perguntar nome, dose e horário.",
  );
  askIf(relationship.includes(FOOD_RELATIONSHIP.guilt), "Sente culpa depois de comer. Quando isso aparece?");
  askIf(relationship.includes(FOOD_RELATIONSHIP.talk), "Preferiu conversar pessoalmente sobre a relação com a comida.");
  askIf(text(answers, "shiftWork") === "Sim", "Como são as refeições nos dias de turno e nos de folga?");
  askIf(sleep < 6, `Dorme cerca de ${formatNumber(sleep)} horas. O que atrapalha o sono?`);
  askIf(!!text(answers, "examResults"), `Pedir os exames. Relatou: ${text(answers, "examResults")}`);
  askIf(!!text(answers, "intoleranceDetails"), "O desconforto com alimentos foi investigado ou é uma percepção?");
  askIf(
    /^Tipo [12]/.test(bristol) || text(answers, "bowelFrequency").startsWith("Menos"),
    "Sinais de intestino preso. Avaliar fibras, água, rotina e remédios.",
  );
  askIf(/^Tipo [67]/.test(bristol), "Fezes amolecidas. Há quanto tempo e com quais alimentos?");
  askIf(!!text(answers, "fears"), `Receio declarado: ${text(answers, "fears")}`);
  askIf(true, bmi ? "Conferir peso e altura na balança: os valores foram relatados." : "Medir peso e altura, se a pessoa concordar.");

  return {
    age: orNull(age),
    bmi: Number.isFinite(bmi) ? { value: bmi, label: classifyBmi(bmi, age, pregnancy === "Gestante") } : null,
    sleepHours: orNull(sleep),
    waterLiters: orNull(number(answers, "waterCups") * 0.2),
    alerts,
    questions,
  };
}

/** Abertura do resumo: quem é, o que busca e o que relata, em uma ou duas frases. */
export function headline(answers: Answers, age: number | null): string {
  const who = [age === null ? "" : `${age} anos`, lower(text(answers, "occupation"))].filter(Boolean).join(", ");
  const goals = list(answers, "goals")
    .filter((goal) => goal !== "Outro")
    .map(lower);
  if (text(answers, "otherGoal")) goals.push(lower(text(answers, "otherGoal")));
  const conditions = list(answers, "conditions").filter((item) => item !== NONE_OF_CONDITIONS);
  return [
    who && `${who}.`,
    goals.length && `Busca ${sentenceList(goals)}.`,
    conditions.length && `Relata ${quoteList(conditions)}.`,
    text(answers, "motivation") && `“${text(answers, "motivation")}”`,
  ]
    .filter(Boolean)
    .join(" ");
}
