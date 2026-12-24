import type { Actor, AuditAction } from "@/domain/audit";
import type { IntakeReport, IntakeStatus, ReportAlert, ReportChange } from "@/domain/intake/types";
import type { NoticeUrgency, PatientNoticeKind } from "@/domain/notices/types";
import type { Measure } from "@/domain/patient/types";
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
  VisitKind,
} from "@/domain/scheduling/types";
import type { BookingInput } from "./patient-dto";

export interface SignInInput {
  password: string;
  /** Do aplicativo ou de recuperação. Falta na primeira tentativa. */
  code?: string;
}

// Agenda

export interface StaffAppointment {
  id: string;
  patient: { id: string; name: string; phone: string };
  kind: VisitKind;
  mode: Mode;
  day: Day;
  start: Minutes;
  end: Minutes;
  status: AppointmentStatus;
  intake: IntakeStatus;
  meetingUrl: string | null;
}

/** Tudo o que ocupa um dia. O que sobra de `hours` está livre. */
export interface DayAgenda {
  day: Day;
  hours: Period[];
  items: StaffAppointment[];
  blocks: Block[];
}

export interface TodayView extends DayAgenda {
  /** Em andamento ou a primeira que vem. Depois da última do dia, é a primeira do próximo dia com consulta. */
  next: NextVisit | null;
  /** Avisos atrasados e de hoje. */
  dueNotices: number;
}

export interface NextVisit {
  appointment: StaffAppointment;
  goal: string | null;
  /** Até 3, as mais graves primeiro. */
  alerts: ReportAlert[];
  alertCount: number;
  /** Aviso pronto para cobrar a anamnese que não chegou. */
  intakeNoticeId: string | null;
}

export interface WeekView {
  monday: Day;
  days: DayAgenda[];
  /** Para desenhar o encaixe do tamanho certo antes de gravar. */
  durations: Record<VisitKind, Minutes>;
}

export type StaffBooking = BookingInput;

export interface BlockInput extends Period {
  fromDay: Day;
  toDay: Day;
  reason: string;
  /** Sem isto, consulta marcada no período devolve `conflicts`. Bloquear nunca cancela ninguém. */
  keepAppointments: boolean;
}

export interface SettingsView {
  rules: AgendaRules;
  practice: Practice;
}

export type SettingsInput = SettingsView;

// Consulta aberta

export interface VisitView {
  appointment: StaffAppointment;
  /** Nulo enquanto o paciente não envia. Rascunho não aparece aqui. */
  report: IntakeReport | null;
  /** Versões anteriores, da mais nova para a mais velha. */
  olderReports: IntakeReport[];
  note: NoteView;
}

export interface NoteView {
  text: string;
  revision: number;
  savedAt: Instant | null;
}

export type NoteInput = Pick<NoteView, "text" | "revision">;

/** Uma linha de "quem abriu e quando". */
export interface AccessEntry {
  id: string;
  at: Instant;
  actor: Actor;
  action: AuditAction;
  outcome: "ok" | "denied";
  intakeVersion: number | null;
}

// Pacientes

export interface PatientListItem {
  id: string;
  name: string;
  phone: string;
  next: { appointmentId: string; day: Day; start: Minutes } | null;
  lastVisit: Day | null;
}

export interface PatientView {
  id: string;
  name: string;
  phone: string;
  next: StaffAppointment | null;
  /** Da mais nova para a mais velha, sem a próxima. */
  visits: PatientVisit[];
  /** O que mudou entre as duas últimas anamneses. */
  changes: ReportChange[];
  measures: MeasureSeries[];
}

export type PatientInput = Pick<PatientView, "name" | "phone">;

export interface PatientVisit {
  appointment: StaffAppointment;
  intakes: { version: number; submittedAt: Instant }[];
  note: string | null;
}

export interface MeasureSeries extends Measure {
  /** Da mais velha para a mais nova. */
  points: { id: string; day: Day; value: number }[];
}

export interface MeasurementInput {
  measureId: string;
  day: Day;
  value: number;
}

// Avisos

export interface NoticeView {
  id: string;
  kind: PatientNoticeKind;
  urgency: NoticeUrgency;
  dueAt: Instant;
  status: "pending" | "prepared";
  appointment: Pick<StaffAppointment, "id" | "patient" | "kind" | "mode" | "day" | "start">;
}

export interface PreparedNotice {
  whatsappUrl: string;
  text: string;
}

// Segurança

export interface SessionView {
  id: string;
  /** Como o aparelho se apresentou, já resumido: "Chrome no Windows". */
  device: string;
  /** Rede de onde veio, cortada: "200.150.10.0/24". */
  network: string;
  startedAt: Instant;
  expiresAt: Instant;
  current: boolean;
}

export interface SecurityView {
  totpEnabled: boolean;
  sessions: SessionView[];
}

export interface TotpSetup {
  secret: string;
  otpauthUrl: string;
}
