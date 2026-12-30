import type { AskedKind, PatientNoticeKind } from "@/domain/notices/types";
import type { Result } from "@/domain/result";
import type { AppointmentStatus, Day, DayStarts, Instant, Slot, VisitKind } from "@/domain/scheduling/types";
import type {
  AccessEntry,
  BlockInput,
  BookingInput,
  BookingOptions,
  ConnectorRequest,
  ConnectorView,
  DraftInput,
  FirstAccessInput,
  IntakeState,
  MeasurementsInput,
  NewBlockInput,
  NoteInput,
  NoticeView,
  PasswordChange,
  PasswordRecovery,
  PatientAppointment,
  PatientInput,
  PatientListItem,
  PatientView,
  PreparedMessage,
  PreparedNotice,
  SecurityView,
  SendingView,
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
  /** Cancela todos os links e devolve um novo, já guardado neste aparelho. */
  replaceLink(): Promise<Result<string, PatientError<"replaceLink">>>;
  calendarHref(): Promise<string>;

  unlockAnswers(lastFourDigits: string): Promise<Result<null, PatientError<"unlockAnswers">>>;
  /** Este aparelho volta a pedir os 4 números. */
  lockAnswers(): Promise<void>;
  intake(): Promise<Result<IntakeState, PatientError<"intake">>>;
  acceptConsent(version: string): Promise<Result<{ acceptedAt: Instant }, PatientError<"acceptConsent">>>;
  saveDraft(input: DraftInput): Promise<Result<{ revision: number; savedAt: Instant }, PatientError<"saveDraft">>>;
  /** Também corrige: enviar de novo cria outra versão e guarda a anterior. */
  submitIntake(input: SubmissionInput): Promise<Result<{ version: number }, PatientError<"submitIntake">>>;
}

/** Tudo o que o painel pede. Toda implementação confere a sessão em cada chamada, não só na página. */
export interface StaffGateway {
  signIn(input: SignInInput): Promise<Result<"signed_in" | "needs_code", StaffError<"signIn">>>;
  /** Consultório recém-instalado: cria a senha, diz quem atende e já entra. Depois disso, é sempre `wrong`. */
  firstAccess(input: FirstAccessInput): Promise<Result<null, StaffError<"firstAccess">>>;
  signOut(): Promise<void>;

  today(day?: Day): Promise<TodayView>;
  week(monday: Day): Promise<WeekView>;
  /** Registra a leitura antes de devolver. */
  visit(appointmentId: string): Promise<VisitView | null>;
  /** Ignora antecedência e janela aberta. */
  freeSlots(input: { kind: VisitKind; from: Day; days: number }): Promise<DayStarts[]>;
  /**
   * Aceita hora fora do expediente, no intervalo ou sobre bloqueio. Só recusa em cima de outra consulta. A mesma chave
   * com outra hora muda a consulta que ela já marcou, e não marca duas.
   */
  createAppointment(
    input: StaffBooking,
  ): Promise<Result<{ id: string; privateLink: string }, StaffError<"createAppointment">>>;
  /**
   * Move a mesma consulta, com a mesma anamnese e o mesmo link, a partir de confirmada, falta ou cancelada.
   * O prazo do paciente não vale aqui.
   */
  reschedule(id: string, slot: Slot): Promise<Result<null, StaffError<"reschedule">>>;
  /** `confirmed` desfaz uma falta ou um atendimento marcado por engano. Cancelada não volta: a hora pode ter outro dono. */
  setStatus(id: string, status: AppointmentStatus): Promise<Result<null, StaffError<"setStatus">>>;
  /** Cancela os links e os aparelhos liberados desta consulta e devolve o novo. */
  renewPrivateLink(id: string): Promise<string>;

  /** As consultas marcadas que o bloqueio pegaria. Não grava nada. */
  previewBlock(input: BlockInput): Promise<StaffAppointment[]>;
  createBlock(input: NewBlockInput): Promise<Result<{ id: string }, StaffError<"createBlock">>>;
  removeBlock(id: string): Promise<void>;
  settings(): Promise<SettingsView>;
  /**
   * As consultas futuras que ficariam fora do novo expediente. Não grava nada. Ajuste inválido volta sem ninguém: quem
   * recusa, com o nome do campo, é `saveSettings`.
   */
  previewSettings(input: SettingsInput): Promise<StaffAppointment[]>;
  /** `conflict` quando outra aba gravou depois que esta leu. */
  saveSettings(input: SettingsView): Promise<Result<{ revision: number }, StaffError<"saveSettings">>>;

  patients(query: string): Promise<PatientListItem[]>;
  patient(id: string): Promise<PatientView | null>;
  /** Corrige nome ou WhatsApp. Trocar o número cancela os links que já saíram. */
  updatePatient(id: string, input: PatientInput): Promise<Result<null, StaffError<"updatePatient">>>;
  /** Sem volta, e só de quem não tem prontuário a guardar: ver `keeping` na ficha. */
  erasePatient(id: string): Promise<Result<null, StaffError<"erasePatient">>>;
  /** As consultas e as medidas de `otherId` passam para `id`. `separatePatient` desfaz. */
  /** A mensagem para quem veio e não marcou a volta. `stale`: já marcou. */
  inviteBack(id: string): Promise<Result<PreparedMessage, StaffError<"inviteBack">>>;
  joinPatients(id: string, otherId: string): Promise<Result<null, StaffError<"joinPatients">>>;
  /** Desfaz: cada consulta volta para a ficha de onde veio. */
  separatePatient(id: string, joinedId: string): Promise<Result<null, StaffError<"separatePatient">>>;
  addMeasurements(patientId: string, input: MeasurementsInput): Promise<Result<null, StaffError<"addMeasurements">>>;
  removeMeasurement(id: string): Promise<Result<null, StaffError<"removeMeasurement">>>;
  saveNote(appointmentId: string, input: NoteInput): Promise<Result<{ revision: number }, StaffError<"saveNote">>>;
  /** Só depois da hora marcada, e nunca de quem faltou. O paciente passa a ler na página da consulta. */
  saveAgreement(
    appointmentId: string,
    input: NoteInput,
  ): Promise<Result<{ revision: number }, StaffError<"saveAgreement">>>;
  intakePdfHref(appointmentId: string): Promise<string>;

  notices(): Promise<NoticeView[]>;
  /** Como as mensagens saem e as que já foram. */
  sending(): Promise<SendingView>;
  /**
   * Usa o aviso aberto desse tipo ou cria um. Soma um link sem cancelar os outros. Quem envia é a pessoa, no WhatsApp.
   */
  prepareMessage(
    appointmentId: string,
    kind: PatientNoticeKind,
  ): Promise<Result<PreparedNotice, StaffError<"prepareMessage">>>;
  /** Com o envio automático ligado, a mensagem que alguém pediu vai para o paciente sem ninguém abrir o WhatsApp. */
  sendNow(appointmentId: string, kind: AskedKind): Promise<Result<void, StaffError<"sendNow">>>;
  markNotice(id: string, status: "sent" | "dismissed"): Promise<void>;

  security(): Promise<SecurityView>;
  /** Pede a senha: com o painel aberto na recepção, outra pessoa ligaria no celular dela e trancaria a dona do lado de fora. */
  beginTotp(password: string): Promise<Result<TotpSetup, StaffError<"beginTotp">>>;
  /** Se a resposta se perder, chamar de novo com um código certo devolve códigos de recuperação novos. */
  confirmTotp(code: string): Promise<Result<{ recoveryCodes: string[] }, StaffError<"confirmTotp">>>;
  disableTotp(code: string): Promise<Result<null, StaffError<"disableTotp">>>;
  endSession(id: string): Promise<void>;
  endOtherSessions(): Promise<void>;
  /** Encerra as outras sessões e zera os aparelhos que dispensam o código. */
  changePassword(input: PasswordChange): Promise<Result<null, StaffError<"changePassword">>>;
  /** Oito novos para o dia em que a senha for esquecida. Os de antes deixam de valer. */
  createRecoveryCodes(
    password: string,
  ): Promise<Result<{ recoveryCodes: string[] }, StaffError<"createRecoveryCodes">>>;
  /** Quem esqueceu a senha: troca, encerra tudo o que estava aberto e já entra. */
  recoverPassword(input: PasswordRecovery): Promise<Result<"signed_in" | "needs_code", StaffError<"recoverPassword">>>;
  /** Quem é o assistente que pede para entrar. Não liga nada. */
  connectorRequest(input: ConnectorRequest): Promise<Result<ConnectorView, StaffError<"connectorRequest">>>;
  /** A pessoa disse que sim. Devolve o endereço que leva a resposta ao assistente. */
  allowConnector(input: ConnectorRequest): Promise<Result<{ redirectTo: string }, StaffError<"allowConnector">>>;
  /** Os 50 mais novos. */
  recentAccess(): Promise<AccessEntry[]>;
}
