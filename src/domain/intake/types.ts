import type { Instant } from "../scheduling/types";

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
  "bowel",
  "activity",
  "day",
  "sleep",
  "message",
] as const;
export type ScreenId = (typeof SCREEN_IDS)[number];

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
  sexAtBirth: string | null;
  figures: ReportFigure[];
  /** As críticas vêm primeiro. */
  alerts: ReportAlert[];
  sections: ReportSection[];
  topics: ReportTopic[];
  /** O que mudou desde a primeira versão. Vazio quando ninguém corrigiu. */
  changes: ReportChange[];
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
}

export interface ReportRow {
  fieldId: string;
  label: string;
  /** Nulo aparece como "Não respondeu": a linha nunca some. */
  value: string | null;
}

/** Assunto para perguntar na consulta. */
export interface ReportTopic {
  text: string;
  /** Veio de algo que a anamnese deixou em aberto. Esses vêm primeiro. */
  open: boolean;
}

export interface ReportChange {
  fieldId: string;
  label: string;
  before: string | null;
  after: string | null;
}
