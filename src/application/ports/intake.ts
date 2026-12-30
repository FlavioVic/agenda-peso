import type { Answers, IntakeReport, IntakeSummary, ScreenId } from "@/domain/intake/types";
import type { Result } from "@/domain/result";
import type { AppointmentStatus, Day, Instant, Mode, Slot, VisitKind } from "@/domain/scheduling/types";

export interface IntakeVersion {
  appointmentId: string;
  /** Começa em 1. */
  version: number;
  answers: Answers;
  consentVersion: string;
  submittedAt: Instant;
}

export interface StoredSummary {
  appointmentId: string;
  /** A versão das respostas que foi lida. */
  version: number;
  summary: IntakeSummary;
  createdAt: Instant;
}

/** Versão enviada nunca muda nem some, e as respostas ficam cifradas; quem chama só vê o texto aberto. */
export interface IntakeRepository {
  /** `conflict` quando esse número de versão já existe. */
  append(version: IntakeVersion): Promise<Result<null, "conflict">>;
  /** Da mais nova para a mais velha. */
  ofAppointment(appointmentId: string): Promise<IntakeVersion[]>;
  ofPatient(patientId: string): Promise<IntakeVersion[]>;
  /** Segunda versão em diante. */
  correctedSince(at: Instant): Promise<Pick<IntakeVersion, "appointmentId" | "version" | "submittedAt">[]>;
  /** Também cifrado. O segundo resumo da mesma versão é ignorado. */
  addSummary(summary: StoredSummary): Promise<void>;
  summaryOf(appointmentId: string, version: number): Promise<StoredSummary | null>;
  /**
   * A última versão de cada consulta confirmada, de `from` em diante, que ainda não tem resumo e cujo aceite é de
   * `consentedSince` ou mais novo. Da consulta mais próxima para a mais distante.
   */
  withoutSummary(options: { from: Day; consentedSince: string }): Promise<{ appointmentId: string; version: number }[]>;
}

export interface Draft {
  appointmentId: string;
  answers: Answers;
  screenId: ScreenId;
  /** Começa em 1. Consulta sem rascunho está na revisão 0. */
  revision: number;
  savedAt: Instant;
}

/** Também cifrado. Dois aparelhos nunca se sobrescrevem: quem está atrás recebe `conflict`. */
export interface DraftRepository {
  find(appointmentId: string): Promise<Draft | null>;
  /** Só grava se a revisão guardada for `draft.revision - 1`. */
  save(draft: Draft): Promise<Result<null, "conflict">>;
  remove(appointmentId: string): Promise<void>;
}

export interface Consent {
  appointmentId: string;
  version: string;
  /** SHA-256 do texto que a pessoa leu, para provar com o que ela concordou. */
  textHash: string;
  mode: Mode;
  acceptedAt: Instant;
}

/** Só acrescenta: aceite antigo continua guardado quando o texto muda. */
export interface ConsentRepository {
  add(consent: Consent): Promise<void>;
  latest(appointmentId: string): Promise<Consent | null>;
}

export interface IntakeDocumentInput extends Slot {
  patientName: string;
  kind: VisitKind;
  mode: Mode;
  report: IntakeReport;
}

export interface RecordDocumentInput {
  patientName: string;
  phone: string;
  /** O dia em que a cópia foi tirada. */
  day: Day;
  /** Da mais nova para a mais velha. */
  visits: (Slot & {
    kind: VisitKind;
    mode: Mode;
    status: AppointmentStatus;
    hasAnswers: boolean;
    note: string | null;
    agreement: string[];
  })[];
  /** Da mais velha para a mais nova. */
  measurements: { measureId: string; day: Day; value: number; method: string | null }[];
}

/** Devolve um PDF completo. O mesmo código roda no Node e no navegador e não grava nada em disco. */
export interface IntakeDocument {
  render(input: IntakeDocumentInput): Promise<Uint8Array>;
  /** A ficha inteira, para entregar à pessoa. */
  renderRecord(input: RecordDocumentInput): Promise<Uint8Array>;
}
