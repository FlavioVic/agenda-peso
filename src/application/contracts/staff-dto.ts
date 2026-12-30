import type { Actor, AuditAction } from "@/domain/audit";
import type { IntakeReport, IntakeStatus, IntakeSummary, ReportAlert, ReportChange } from "@/domain/intake/types";
import type { NoticeUrgency, PatientNoticeKind } from "@/domain/notices/types";
import type { Keeping } from "@/domain/patient/retention";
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
  Slot,
  VisitKind,
} from "@/domain/scheduling/types";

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
  /** Respondeu ao aviso dizendo que vem, neste horário. */
  saidComing: boolean;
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
  /** Nenhum dia da semana tem horário: ninguém consegue marcar. */
  isClosed: boolean;
  /** Em andamento ou a primeira que vem. Depois da última do dia, é a primeira do próximo dia com consulta. */
  next: NextVisit | null;
  /** Já terminaram e ninguém disse se a pessoa veio. Inclui dias anteriores, da mais velha para a mais nova. */
  unresolved: StaffAppointment[];
  /** O que o paciente mudou desde o começo do último dia de atendimento. Até 5, da mais nova para a mais velha. */
  news: NewsItem[];
}

export interface NewsItem {
  id: string;
  at: Instant;
  /** `intake_corrected`: corrigiu depois que o nutricionista leu. */
  change: "booked" | "rescheduled" | "cancelled" | "intake_corrected";
  appointment: StaffAppointment;
}

export interface NextVisit {
  appointment: StaffAppointment;
  age: number | null;
  goal: string | null;
  /** Até 3, as mais graves primeiro. */
  alerts: ReportAlert[];
  alertCount: number;
  /** Dia da anamnese de onde a atenção veio, quando não é desta consulta. */
  alertsFrom: Day | null;
  lastNote: string | null;
}

export interface WeekView {
  monday: Day;
  days: DayAgenda[];
  /** Para desenhar o encaixe do tamanho certo antes de gravar. */
  durations: Record<VisitKind, Minutes>;
  /** Para avisar que o encaixe cai no intervalo. */
  bufferMinutes: Minutes;
}

export interface StaffBooking extends Slot {
  kind: VisitKind;
  mode: Mode;
  patient: { id: string } | PatientInput;
  idempotencyKey: string;
}

export interface BlockInput extends Period {
  fromDay: Day;
  toDay: Day;
  reason: string;
  /** Sem isto, consulta marcada no período devolve `conflicts`. Bloquear nunca cancela ninguém. */
  keepAppointments: boolean;
}

export interface NewBlockInput extends BlockInput {
  /** A mesma chave de novo troca o bloqueio que ela já tinha criado, em vez de criar outro por cima. */
  idempotencyKey: string;
}

export interface SettingsInput {
  rules: AgendaRules;
  practice: Practice;
}

export interface SettingsView extends SettingsInput {
  /** Sobe a cada gravação. Quem grava devolve o que leu, para uma aba antiga não desfazer o que a outra mudou. */
  revision: number;
}

// Consulta aberta

export interface VisitView {
  appointment: StaffAppointment;
  /** Nulo enquanto o paciente não envia. Rascunho não aparece aqui. */
  report: IntakeReport | null;
  /** Versões anteriores, da mais nova para a mais velha. */
  olderReports: IntakeReport[];
  note: NoteView;
  /** O que ficou combinado, um por linha. O paciente lê pelo link. */
  agreement: NoteView;
  /** A última consulta feita da mesma pessoa. */
  previous: PreviousVisit | null;
  /** A última anamnese enviada, quando esta consulta não tem a dela. */
  lastIntake: { appointmentId: string; day: Day; report: IntakeReport } | null;
  /**
   * Veio como primeira consulta, mas o nome e o WhatsApp são de uma ficha que já tinha outra (D84). Vale até dizer "Veio":
   * é nessa hora que se confere quem é a pessoa.
   */
  matchesFile: boolean;
  /** O que a IA escreveu sobre `report`. Nulo sem IA, sem o aceite que fala dela ou enquanto não fica pronto. */
  summary: IntakeSummary | null;
  /** Erraram demais os 4 números: só um link novo destrava. */
  answersLocked: boolean;
}

export interface PreviousVisit {
  appointmentId: string;
  day: Day;
  note: string | null;
  agreement: string[];
  measures: MeasuredValue[];
}

export interface NoteView {
  text: string;
  revision: number;
  savedAt: Instant | null;
}

export type NoteInput = Pick<NoteView, "text" | "revision">;

/** Uma linha de "Últimos acessos". */
export interface AccessEntry {
  id: string;
  at: Instant;
  actor: Actor;
  action: AuditAction;
  outcome: "ok" | "denied";
  intakeVersion: number | null;
  /** "Safari no iPhone". */
  device: string | null;
  appointment: { id: string; patientName: string } | null;
  /** De quem é a linha, também quando ela é da ficha e não de uma consulta. */
  patient: { id: string; name: string } | null;
}

// Pacientes

export interface PatientListItem {
  id: string;
  name: string;
  phone: string;
  next: { appointmentId: string; day: Day; start: Minutes } | null;
  lastVisit: Day | null;
  /** O dia em que foi chamada para voltar, se ainda não voltou. */
  calledOn: Day | null;
}

export interface PatientView {
  id: string;
  name: string;
  phone: string;
  next: StaffAppointment | null;
  calledOn: Day | null;
  /** Da mais nova para a mais velha, sem a próxima. */
  visits: PatientVisit[];
  /** O que mudou entre as duas últimas anamneses. */
  changes: ReportChange[];
  measures: MeasureSeries[];
  /** Outros cadastros com o mesmo WhatsApp. */
  samePhone: { id: string; name: string }[];
  /** As fichas que foram juntadas nesta. */
  joined: { id: string; name: string }[];
  /** Se dá para apagar o cadastro hoje. */
  keeping: Keeping;
}

export type PatientInput = Pick<PatientView, "name" | "phone">;

export interface PatientVisit {
  appointment: StaffAppointment;
  intakes: { version: number; submittedAt: Instant }[];
  note: string | null;
  agreement: string[];
}

export interface MeasureSeries extends Measure {
  /** Da mais velha para a mais nova. */
  points: { id: string; day: Day; value: number; method: string | null }[];
}

export interface MeasuredValue {
  measureId: string;
  value: number;
}

export interface MeasurementsInput {
  day: Day;
  values: MeasuredValue[];
  /** "Bioimpedância", "dobras". */
  method: string | null;
  /** A mesma chave de novo troca as medidas que ela já tinha gravado, em vez de somar. */
  idempotencyKey: string;
}

// Avisos

export interface NoticeView {
  id: string;
  kind: PatientNoticeKind;
  urgency: NoticeUrgency;
  dueAt: Instant;
  status: "pending" | "prepared";
  /** O envio automático tentou e não conseguiu. */
  isStuck: boolean;
  appointment: Pick<StaffAppointment, "id" | "patient" | "kind" | "mode" | "day" | "start">;
}

export interface PreparedMessage {
  whatsappUrl: string;
  text: string;
}

export interface PreparedNotice extends PreparedMessage {
  noticeId: string;
}

// Segurança
