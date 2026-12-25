import type { Result } from "@/domain/result";
import type { Day, Instant, Slot } from "@/domain/scheduling/types";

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
}

/** A mesma chave devolve sempre o mesmo cadastro, mesmo com dois pedidos ao mesmo tempo. */
export interface PatientRepository {
  findOrAdd(patient: NewPatient): Promise<PatientRecord>;
  /** `already_exists` quando a chave nova é de outro cadastro. */
  update(patient: Omit<NewPatient, "createdAt">): Promise<Result<null, "already_exists">>;
  find(id: string): Promise<PatientRecord | null>;
  samePhone(phone: string): Promise<PatientRecord[]>;
  /** `text` vem sem acento e em minúsculas e procura no nome e no telefone. Vazio traz todos. */
  search(text: string, moment: Slot): Promise<PatientSummary[]>;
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
