import type { Result } from "@/domain/result";
import type { AppointmentStatus, Day, DayStarts, Instant, Slot, VisitKind } from "@/domain/scheduling/types";
import type {
  AccessEntry,
  BlockInput,
  BookingInput,
  BookingOptions,
  DraftInput,
  IntakeState,
  MeasurementInput,
  NoteInput,
  NoticeView,
  PatientAppointment,
  PatientInput,
  PatientListItem,
  PatientView,
  PreparedNotice,
  SecurityView,
  SettingsInput,
  SettingsView,
  SignInInput,
  StaffAppointment,
  StaffBooking,
  SubmissionInput,
  TodayView,
  TotpSetup,
  VisitView,
  WeekView,
} from "./dto";
import type { PatientError, StaffError } from "./errors";

/**
 * Tudo o que as telas do paciente pedem. A consulta é sempre a do link que este aparelho guardou:
 * nenhum método recebe o id dela, então não há como pedir a de outra pessoa.
 */
export interface PatientGateway {
  bookingOptions(): Promise<BookingOptions>;
  book(input: BookingInput): Promise<Result<PatientAppointment, PatientError<"book">>>;

  /** Nulo quando não há link, ou quando ele está errado ou vencido. A resposta não diz qual dos três. */
  appointment(): Promise<PatientAppointment | null>;
  rescheduleOptions(): Promise<DayStarts[]>;
  reschedule(slot: Slot): Promise<Result<PatientAppointment, PatientError<"reschedule">>>;
  cancel(): Promise<Result<null, PatientError<"cancel">>>;
  privateLink(): Promise<string>;
  calendarHref(): Promise<string>;

  unlockAnswers(lastFourDigits: string): Promise<Result<null, PatientError<"unlockAnswers">>>;
  intake(): Promise<Result<IntakeState, PatientError<"intake">>>;
  acceptConsent(version: string): Promise<Result<{ acceptedAt: Instant }, PatientError<"acceptConsent">>>;
  saveDraft(input: DraftInput): Promise<Result<{ revision: number; savedAt: Instant }, PatientError<"saveDraft">>>;
  /** Também corrige: enviar de novo cria outra versão e guarda a anterior. */
  submitIntake(input: SubmissionInput): Promise<Result<{ version: number }, PatientError<"submitIntake">>>;
}

/** Tudo o que o painel pede. Toda implementação confere a sessão em cada chamada, não só na página. */
export interface StaffGateway {
  signIn(input: SignInInput): Promise<Result<"signed_in" | "needs_code", StaffError<"signIn">>>;
  signOut(): Promise<void>;

  today(day?: Day): Promise<TodayView>;
  week(monday: Day): Promise<WeekView>;
  /** Registra a leitura antes de devolver. */
  visit(appointmentId: string): Promise<VisitView | null>;
  freeSlots(input: { kind: VisitKind; from: Day; days: number }): Promise<DayStarts[]>;
  createAppointment(
    input: StaffBooking,
  ): Promise<Result<{ id: string; privateLink: string }, StaffError<"createAppointment">>>;
  reschedule(id: string, slot: Slot): Promise<Result<null, StaffError<"reschedule">>>;
  /** `confirmed` desfaz uma falta ou um atendimento marcado por engano. Cancelada não volta: a hora pode ter outro dono. */
  setStatus(id: string, status: AppointmentStatus): Promise<Result<null, StaffError<"setStatus">>>;
  /** Cancela os links e os aparelhos liberados desta consulta e devolve o novo. */
  renewPrivateLink(id: string): Promise<string>;

  /** As consultas marcadas que o bloqueio pegaria. Não grava nada. */
  previewBlock(input: BlockInput): Promise<StaffAppointment[]>;
  createBlock(input: BlockInput): Promise<Result<{ id: string }, StaffError<"createBlock">>>;
  removeBlock(id: string): Promise<void>;
  settings(): Promise<SettingsView>;
  /** As consultas futuras que ficariam fora do novo expediente. Não grava nada. */
  previewSettings(input: SettingsInput): Promise<StaffAppointment[]>;
  saveSettings(input: SettingsInput): Promise<Result<null, StaffError<"saveSettings">>>;

  patients(query: string): Promise<PatientListItem[]>;
  patient(id: string): Promise<PatientView | null>;
  /** Corrige nome ou WhatsApp. Trocar o número cancela os links que já saíram. */
  updatePatient(id: string, input: PatientInput): Promise<Result<null, StaffError<"updatePatient">>>;
  addMeasurement(patientId: string, input: MeasurementInput): Promise<Result<null, StaffError<"addMeasurement">>>;
  saveNote(appointmentId: string, input: NoteInput): Promise<Result<{ revision: number }, StaffError<"saveNote">>>;
  intakePdfHref(appointmentId: string): Promise<string>;
  accessLog(appointmentId: string): Promise<AccessEntry[]>;

  notices(): Promise<NoticeView[]>;
  /** Monta a mensagem com um link novo. Quem envia é a pessoa, no WhatsApp. */
  prepareNotice(id: string): Promise<Result<PreparedNotice, StaffError<"prepareNotice">>>;
  markNotice(id: string, status: "sent" | "dismissed"): Promise<void>;

  security(): Promise<SecurityView>;
  beginTotp(): Promise<TotpSetup>;
  confirmTotp(code: string): Promise<Result<{ recoveryCodes: string[] }, StaffError<"confirmTotp">>>;
  disableTotp(code: string): Promise<Result<null, StaffError<"disableTotp">>>;
  endSession(id: string): Promise<void>;
}
