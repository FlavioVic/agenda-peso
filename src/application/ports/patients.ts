import type { Result } from "@/domain/result";
import type { Day, Instant, Slot } from "@/domain/scheduling/types";
import type { AccessToken } from "./access";
import type { AppointmentChange } from "./agenda";
import type { AuditEntry } from "./audit";
import type { Consent } from "./intake";
import type { NoticeStatus } from "@/domain/notices/types";

export interface PatientRecord {
  id: string;
  name: string;
  /** DDD e número, só dígitos. */
  phone: string;
}

export interface NewPatient extends PatientRecord {
  /** Junta WhatsApp e nome sem acento e sem caixa. Vem pronta do domínio. */
  key: string;
  createdAt: Instant;
}

export interface PatientSummary extends PatientRecord {
  next: (Slot & { appointmentId: string }) | null;
  lastVisit: Day | null;
  calledAt: Instant | null;
}

/** O que ficou anotado em volta das consultas de uma pessoa. De link, só as datas: o código não diz nada a ninguém. */
export interface PatientFootprint {
  changes: (Pick<AppointmentChange, "type" | "by" | "at"> & { appointmentId: string })[];
  consents: Consent[];
  links: (Pick<AccessToken, "appointmentId" | "use" | "createdBy" | "createdAt" | "expiresAt"> & {
    revokedAt: Instant | null;
  })[];
  notices: { appointmentId: string; kind: string; dueAt: Instant; status: NoticeStatus; statusAt: Instant | null }[];
  accesses: (Pick<AuditEntry, "at" | "action" | "actor" | "intakeVersion" | "outcome"> & { subjectId: string })[];
}

/** `kept_record` e `unresolved_visit`: ver `Keeping`, no domínio. */
export type ErasureOutcome = "erased" | "kept_record" | "unresolved_visit" | "not_found";

/** A mesma chave devolve sempre o mesmo cadastro, mesmo com dois pedidos ao mesmo tempo. */
export interface PatientRepository {
  findOrAdd(patient: NewPatient): Promise<PatientRecord>;
  /** `already_exists` quando a chave nova é de outro cadastro. */
  update(patient: Omit<NewPatient, "createdAt">): Promise<Result<null, "already_exists">>;
  find(id: string): Promise<PatientRecord | null>;
  samePhone(phone: string): Promise<PatientRecord[]>;
  /** `text` vem sem acento e em minúsculas e procura no nome e no telefone. Vazio traz todos. */
  search(text: string, moment: Slot): Promise<PatientSummary[]>;
  /** Quando a pessoa foi chamada para voltar. Fica só a última vez. */
  noteCall(id: string, at: Instant): Promise<void>;
  lastCall(id: string): Promise<Instant | null>;
  /** As fichas que foram juntadas nesta. Fora daqui elas não aparecem em lugar nenhum. */
  joinedTo(id: string): Promise<PatientRecord[]>;
  /** Consultas e medidas de `id` passam para `into`. Quem marcar com os dados antigos cai na ficha que ficou. */
  join(id: string, into: string): Promise<void>;
  /** Cada consulta e cada medida volta para a ficha de onde veio. */
  separate(id: string): Promise<void>;
  footprint(id: string): Promise<PatientFootprint>;
  /** Sem volta. Leva junto as fichas juntadas, e quem tem prontuário a guardar é recusado. */
  erase(id: string): Promise<ErasureOutcome>;
}

export interface Measurement {
  id: string;
  patientId: string;
  measureId: string;
  day: Day;
  value: number;
  method: string | null;
}

/** Valor e método ficam cifrados juntos; quem chama só vê os dois abertos. */
export interface MeasurementRepository {
  /** A mesma chave de novo, no mesmo paciente, troca o que ela tinha gravado. */
  add(measurements: Measurement[], idempotencyKey: string): Promise<void>;
  find(id: string): Promise<Measurement | null>;
  remove(id: string): Promise<void>;
  /** Da mais velha para a mais nova. */
  ofPatient(patientId: string): Promise<Measurement[]>;
}

export interface Note {
  appointmentId: string;
  text: string;
  /** Começa em 1. Consulta sem anotação está na revisão 0. */
  revision: number;
  savedAt: Instant;
}

/** O texto fica cifrado, e gravar por cima de uma revisão mais nova é recusado. */
export interface NoteRepository {
  find(appointmentId: string): Promise<Note | null>;
  /** Só grava se a revisão guardada for `note.revision - 1`. */
  save(note: Note): Promise<Result<null, "conflict">>;
  ofPatient(patientId: string): Promise<Note[]>;
}
