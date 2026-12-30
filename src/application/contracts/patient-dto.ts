import type { Answers, IntakeStatus, ScreenId } from "@/domain/intake/types";
import type {
  AppointmentStatus,
  Day,
  DayStarts,
  Instant,
  Minutes,
  Mode,
  Practice,
  Slot,
  VisitKind,
} from "@/domain/scheduling/types";

/** Quem responde pelos dados. Preenche o texto do aceite e o de "Como usamos seus dados". */
export type Responsible = Pick<Practice, "professionalName" | "professionalCrn" | "privacyContact" | "city">;

export interface KindOptions {
  kind: VisitKind;
  durationMinutes: Minutes;
  modes: Mode[];
  /** Só os dias com pelo menos um horário livre. */
  days: DayStarts[];
}

export interface BookingOptions {
  kinds: KindOptions[];
  changeNoticeMinutes: Minutes;
  responsible: Responsible;
  /** WhatsApp do consultório, para quem precisa de hoje ou passou do limite. Só dígitos. */
  practicePhone: string | null;
}

export interface BookingInput extends Slot {
  kind: VisitKind;
  mode: Mode;
  name: string;
  phone: string;
  /** UUID que a tela cria uma vez e repete ao tentar de novo: a mesma chave nunca marca duas consultas. */
  idempotencyKey: string;
}

export interface PatientAppointment {
  kind: VisitKind;
  mode: Mode;
  day: Day;
  start: Minutes;
  end: Minutes;
  status: AppointmentStatus;
  patientFirstName: string;
  professionalName: string;
  /** Endereço, quando é presencial. */
  place: string | null;
  /** Endereço da chamada, quando é on-line. */
  meetingUrl: string | null;
  /** WhatsApp do consultório, para quando já passou do prazo de mudar sozinho. Só dígitos. */
  practicePhone: string | null;
  canChange: boolean;
  changeUntil: Instant;
  /** Aí `canChange` é verdadeiro sem prazo: remarcar traz a mesma consulta de volta. */
  cancelledByPractice: boolean;
  /** `closed`: a consulta começou ou foi cancelada, e a anamnese não abre mais para o paciente. */
  intake: IntakeStatus | "closed";
  /** O que ficou combinado nesta consulta. Nulo quando não há nada; sem `items`, falta digitar os 4 números. */
  agreement: { items: string[] | null } | null;
}

export interface IntakeState {
  consent: { version: string; acceptedAt: Instant | null };
  responsible: Responsible;
  answers: Answers;
  /** Onde a pessoa parou. Nulo é o começo. */
  screenId: ScreenId | null;
  /** Volta em `saveDraft` e `submitIntake`; quem estiver atrás recebe `conflict`. */
  revision: number;
  status: IntakeStatus;
  editableUntil: Instant;
}

export interface DraftInput {
  answers: Answers;
  screenId: ScreenId;
  revision: number;
}

export type SubmissionInput = Pick<DraftInput, "answers" | "revision">;
