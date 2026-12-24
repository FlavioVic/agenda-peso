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
  /** Sobe a cada mudança. É o SEQUENCE do arquivo de calendário. */
  sequence: number;
  intake: IntakeStatus;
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

/** Duas consultas não canceladas nunca se cruzam, e uma chave de tentativa marca uma vez só, com ou sem a trava. */
export interface AppointmentRepository {
  add(appointment: NewAppointment, change: Change): Promise<Result<null, "slot_taken">>;
  move(id: string, to: Slot & Period, change: Change): Promise<Result<null, "slot_taken">>;
  setStatus(id: string, status: AppointmentStatus, change: Change): Promise<void>;
  find(id: string): Promise<AppointmentRecord | null>;
  /** A consulta que uma tentativa anterior com esta chave já marcou. */
  findByKey(idempotencyKey: string): Promise<AppointmentRecord | null>;
  /** Todas as situações, com os dois dias incluídos, em ordem de horário. */
  between(from: Day, to: Day): Promise<AppointmentRecord[]>;
  /** A primeira confirmada que ainda não terminou nesse momento. */
  firstEndingAfter(moment: Slot): Promise<AppointmentRecord | null>;
  /** Da mais nova para a mais velha. */
  ofPatient(patientId: string): Promise<AppointmentRecord[]>;
  /** Quantas confirmadas este número ainda tem pela frente. */
  countUpcoming(phone: string, moment: Slot): Promise<number>;
}

/** Feriado liberado pelo nutricionista não volta: cada ano entra uma vez só. */
export interface BlockRepository {
  between(from: Day, to: Day): Promise<Block[]>;
  add(block: Block): Promise<void>;
  remove(id: string): Promise<void>;
  addHolidays(year: number, holidays: Block[]): Promise<void>;
}

export interface Settings {
  rules: AgendaRules;
  practice: Practice;
}

/** Sempre existe uma configuração, e ela é gravada inteira. */
export interface SettingsRepository {
  read(): Promise<Settings>;
  save(settings: Settings): Promise<void>;
}
