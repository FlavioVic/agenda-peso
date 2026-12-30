import type { Actor } from "@/domain/audit";
import type { IntakeStatus } from "@/domain/intake/types";
import type { Result } from "@/domain/result";
import type {
  AgendaRules,
  AppointmentStatus,
  Block,
  Day,
  Instant,
  Minutes,
  Mode,
  Period,
  Practice,
  Slot,
  VisitKind,
} from "@/domain/scheduling/types";
import type { PatientRecord } from "./patients";

export interface AppointmentRecord extends Slot {
  id: string;
  patient: PatientRecord;
  kind: VisitKind;
  mode: Mode;
  end: Minutes;
  status: AppointmentStatus;
  cancelledBy: Actor | null;
  /** Sobe a cada mudança. É o SEQUENCE do arquivo de calendário. */
  sequence: number;
  intake: IntakeStatus;
  /** Respondeu ao aviso dizendo que vem. Vale só para este horário: qualquer mudança apaga. */
  saidComing: boolean;
  createdAt: Instant;
}

export interface NewAppointment extends Slot {
  id: string;
  patientId: string;
  kind: VisitKind;
  mode: Mode;
  end: Minutes;
  idempotencyKey: string;
}

/** Quem mudou e quando. Toda mudança entra no histórico da consulta junto com ela. */
export interface Change {
  by: Actor;
  at: Instant;
}

export interface AppointmentChange extends Change {
  id: string;
  type: "booked" | "rescheduled" | "cancelled" | "completed" | "no_show" | "reopened";
  appointment: AppointmentRecord;
}

/** Duas consultas não canceladas nunca se cruzam, e uma chave de tentativa marca uma vez só, com ou sem a trava. */
export interface AppointmentRepository {
  add(appointment: NewAppointment, change: Change): Promise<Result<null, "slot_taken">>;
  /** Também a partir de `no_show` e `cancelled`; a consulta volta a `confirmed`. */
  move(id: string, to: Slot & Period, change: Change): Promise<Result<null, "slot_taken">>;
  setStatus(id: string, status: AppointmentStatus, change: Change): Promise<void>;
  find(id: string): Promise<AppointmentRecord | null>;
  /** Ninguém mais grava nesta consulta até o fim da transação: o que se ler dela daqui em diante é o que vale. */
  hold(id: string): Promise<void>;
  /** A consulta que uma tentativa anterior com esta chave já marcou. */
  findByKey(idempotencyKey: string): Promise<AppointmentRecord | null>;
  /** Todas as situações, com os dois dias incluídos, em ordem de horário. */
  between(from: Day, to: Day): Promise<AppointmentRecord[]>;
  /** A primeira confirmada que ainda não terminou nesse momento. */
  firstEndingAfter(moment: Slot): Promise<AppointmentRecord | null>;
  /** Confirmadas que já terminaram, da mais velha para a mais nova. */
  unresolved(moment: Slot): Promise<AppointmentRecord[]>;
  /** Do histórico, da mais nova para a mais velha. */
  changesSince(at: Instant): Promise<AppointmentChange[]>;
  /** Da mais nova para a mais velha. */
  ofPatient(patientId: string): Promise<AppointmentRecord[]>;
  /** Guarda o "eu vou". Não é mudança da agenda: `sequence` não sobe e nada entra no histórico. */
  markComing(id: string): Promise<void>;
  /** As confirmadas deste número que ainda não terminaram, em ordem de horário. */
  upcomingOf(phone: string, moment: Slot): Promise<AppointmentRecord[]>;
  /** Quantas confirmadas este número ainda tem pela frente. */
  countUpcoming(phone: string, moment: Slot): Promise<number>;
}

export interface NewBlock extends Block {
  idempotencyKey: string;
}

/** Feriado liberado pelo nutricionista não volta: cada ano entra uma vez só. */
export interface BlockRepository {
  between(from: Day, to: Day): Promise<Block[]>;
  /** O que uma tentativa anterior com esta chave já criou. */
  findByKey(idempotencyKey: string): Promise<Block | null>;
  add(block: NewBlock): Promise<void>;
  remove(id: string): Promise<void>;
  addHolidays(year: number, holidays: Block[]): Promise<void>;
}

export interface Settings {
  rules: AgendaRules;
  practice: Practice;
}

export interface StoredSettings extends Settings {
  /** Sobe a cada gravação. */
  revision: number;
}

/** Sempre existe uma configuração, e ela é gravada inteira. */
export interface SettingsRepository {
  read(): Promise<StoredSettings>;
  save(settings: Settings): Promise<void>;
}
