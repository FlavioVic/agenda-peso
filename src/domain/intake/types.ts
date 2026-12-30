import type { Day, Instant, Mode } from "../scheduling/types";

/** As telas da anamnese, na ordem em que a pessoa responde. */
export const SCREEN_IDS = [
  "consent",
  "goals",
  "birth",
  "obstacles",
  "measures",
  "conditions",
  "medication",
  "allergy",
  "pattern",
  "activity",
  "day",
  "sleep",
  "message",
] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

/** O que muda as telas e não vem das respostas. `measures` só existe no on-line. */
export interface IntakeContext {
  mode: Mode;
  today: Day;
}

export type AnswerValue = string | string[];

/** Respostas pelo id do campo. Pergunta sem resposta não tem chave: nunca texto vazio nem `undefined`. */
export type Answers = Record<string, AnswerValue>;

export type IntakeStatus = "not_started" | "draft" | "sent";

/**
 * A anamnese pronta para o nutricionista ler, igual no painel e no PDF. Ordem de leitura: atenção,
 * objetivo, saúde, números, rotina, um dia comum, perguntar na consulta.
 */
export interface IntakeReport {
  version: number;
  submittedAt: Instant;
  age: number | null;
  /** Vai ao lado da idade. Só em menor de 18. */
  guardianName: string | null;
  sexAtBirth: string | null;
  figures: ReportFigure[];
  /** As críticas vêm primeiro. */
  alerts: ReportAlert[];
  sections: ReportSection[];
  topics: ReportTopic[];
  /** O que mudou desde a primeira versão. Vazio quando ninguém corrigiu. */
  changes: ReportChange[];
}

/** O que a IA escreveu depois de ler as respostas. Apoio de leitura: não entra no prontuário nem no PDF. */
export interface IntakeSummary {
  /** Duas ou três frases. */
  overview: string;
  /** O que ligar uma resposta à outra mostrou. */
  points: string[];
  questions: string[];
}

/** Peso, altura e IMC, como o paciente informou. `note` traz a faixa do IMC ou por que ele não foi classificado. */
export interface ReportFigure {
  id: string;
  label: string;
  value: string | null;
  note: string | null;
}

export interface ReportAlert {
  id: string;
  severity: "critical" | "watch";
  title: string;
  detail: string;
}

export interface ReportSection {
  id: "goal" | "health" | "routine" | "day";
  title: string;
  rows: ReportRow[];
  /** Rótulos sem resposta, para uma linha só no fim. Em `health` fica vazio: lá a linha aparece com `value` nulo. */
  unanswered: string[];
}

export interface ReportRow {
  fieldId: string;
  label: string;
  /** Nulo aparece como "Não respondeu", e só em `health`. */
  value: string | null;
}

/** Assunto para perguntar na consulta. */
export interface ReportTopic {
  id: string;
  text: string;
  /** Tem motivo: ficou em aberto, não foi perguntado ou uma resposta puxou. O painel mostra só estes; o PDF, todos. */
  raised: boolean;
}

export interface ReportChange {
  fieldId: string;
  label: string;
  before: string | null;
  after: string | null;
}
