import type { Instant } from "../scheduling/types";
import { alertsFor } from "./alerts";
import type { BmiBand } from "./bmi";
import { compareAnswers } from "./changes";
import { displayAnswer } from "./display";
import { type Evidence, evidenceFrom } from "./evidence";
import { type FieldId, FIELDS } from "./fields";
import { screensFor, visibleQuestions } from "./screens";
import { topicsFor } from "./topics";
import type { Answers, IntakeContext, IntakeReport, ReportFigure, ReportSection } from "./types";

export interface SubmittedIntake {
  version: number;
  answers: Answers;
  submittedAt: Instant;
}

/** Em cada parte, os campos na ordem das telas. Nascimento, sexo e responsável vão no alto; peso e altura, nos números. */
const SECTIONS: { id: ReportSection["id"]; title: string; fields: FieldId[] }[] = [
  { id: "goal", title: "Objetivo e recado", fields: ["goals", "otherGoal", "message"] },
  {
    id: "health",
    title: "Saúde",
    fields: [
      "pregnancy",
      "conditions",
      "conditionDetails",
      "takesMedication",
      "medications",
      "allergy",
      "allergyFoods",
      "otherAllergyFood",
      "allergyReactions",
    ],
  },
  {
    id: "routine",
    title: "Rotina",
    fields: ["obstacles", "eatingPattern", "dislikes", "exercises", "activities", "sleep"],
  },
  { id: "day", title: "Um dia comum", fields: ["morning", "lunch", "afternoon", "evening"] },
];

function sectionsFrom(answers: Answers, asked: Set<FieldId>): ReportSection[] {
  return SECTIONS.map(({ id, title, fields }) => {
    // O que foi respondido fica, mesmo que a condição tenha mudado com o tempo: a pessoa fez aniversário, por exemplo.
    const rows = fields
      .filter((fieldId) => asked.has(fieldId) || answers[fieldId] !== undefined)
      .map((fieldId) => ({ fieldId, label: FIELDS[fieldId].label, value: displayAnswer(fieldId, answers) }));
    // Em saúde, o silêncio também informa: a linha fica no lugar.
    if (id === "health") return { id, title, rows, unanswered: [] };
    return {
      id,
      title,
      rows: rows.filter(({ value }) => value !== null),
      unanswered: rows.filter(({ value }) => value === null).map(({ label }) => label),
    };
  });
}

const BANDS: Record<BmiBand, string> = {
  low: "Baixo peso",
  adequate: "Adequado",
  over: "Sobrepeso",
  obesity_1: "Obesidade grau 1",
  obesity_2: "Obesidade grau 2",
  obesity_3: "Obesidade grau 3",
};

function bmiNote({ bmi, band, age, has }: Evidence): string {
  if (bmi === null) return "Falta peso ou altura";
  if (band) return age !== null && age >= 60 ? `${BANDS[band]}, na faixa de 60 anos ou mais` : BANDS[band];
  return has("pregnancy", "pregnant")
    ? "Sem faixa: na gestação, usar o peso de antes dela"
    : "Sem faixa: antes dos 20 anos, usar a curva de IMC para idade";
}

/** Vazio quando a tela não existiu: no presencial, peso e altura se medem lá. */
function figuresFrom(evidence: Evidence, asked: Set<FieldId>): ReportFigure[] {
  const { answers, bmi } = evidence;
  const reported = (["weight", "height"] as const).filter((id) => asked.has(id) || answers[id] !== undefined);
  if (reported.length === 0) return [];
  return [
    ...reported.map((id) => ({ id, label: FIELDS[id].label, value: displayAnswer(id, answers), note: null })),
    { id: "bmi", label: "IMC", value: bmi?.toFixed(1).replace(".", ",") ?? null, note: bmiNote(evidence) },
  ];
}

/**
 * `first` são as respostas da primeira versão. `context.today` decide a idade: hoje, para a consulta que ainda vem,
 * e o dia dela depois que passou, porque o prontuário não envelhece.
 */
export function buildReport(
  { version, answers, submittedAt }: SubmittedIntake,
  first: Answers,
  context: IntakeContext,
): IntakeReport {
  const evidence = evidenceFrom(answers, context);
  const asked = new Set(
    screensFor(context).flatMap(({ id }) => visibleQuestions(id, answers, context).map((question) => question.id)),
  );
  return {
    version,
    submittedAt,
    age: evidence.age,
    guardianName: asked.has("guardianName") ? displayAnswer("guardianName", answers) : null,
    sexAtBirth: displayAnswer("sexAtBirth", answers),
    figures: figuresFrom(evidence, asked),
    alerts: alertsFor(evidence),
    sections: sectionsFrom(answers, asked),
    topics: topicsFor(evidence),
    changes: compareAnswers(first, answers),
  };
}
