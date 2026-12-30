import type { Result } from "@/domain/result";
import type { DayStarts, VisitKind } from "@/domain/scheduling/types";
import type {
  BookingOptions,
  ConnectorRequest,
  ConnectorView,
  IntakeState,
  NoticeView,
  PatientAppointment,
  PatientListItem,
  PatientView,
  SecurityView,
  SendingView,
  SettingsView,
  TodayView,
  VisitView,
  WeekView,
} from "./dto";
import type { PatientError } from "./errors";

/**
 * O que cada tela recebe em `initial`. A página do Next e a rota da demonstração montam este mesmo
 * objeto, com a primeira pintura inteira: a tela não busca nada ao abrir.
 */
export interface ScreenInitials {
  /** Este aparelho já abriu uma consulta: a porta leva direto a ela. */
  WelcomeScreen: { hasAppointment: boolean };
  /** `asked`: o tipo de consulta que o link já traz escolhido. */
  BookingScreen: BookingOptions & { asked?: VisitKind };
  /** Nulo: link ausente, errado ou vencido. */
  AppointmentScreen: PatientAppointment | null;
  RescheduleScreen: { appointment: PatientAppointment; days: DayStarts[] };
  IntakeScreen: { appointment: PatientAppointment; intake: Result<IntakeState, PatientError<"intake">> };

  /** Vitrine: a senha é a mesma para todos, e quem esqueceu pede de novo a quem mandou o link. */
  /** `isFirst`: ninguém criou a senha ainda. */
  SignInScreen: { isShared: boolean; isFirst: boolean };
  TodayScreen: TodayView;
  WeekScreen: WeekView;
  VisitScreen: VisitView;
  PatientsScreen: PatientListItem[];
  PatientScreen: PatientView;
  NoticesScreen: { notices: NoticeView[]; sending: SendingView };
  /** Nulo: pedido torto ou de quem não se conhece. */
  ConnectScreen: { request: ConnectorRequest; view: ConnectorView } | null;
  SettingsScreen: { settings: SettingsView; security: SecurityView };
}

export type ScreenName = keyof ScreenInitials;

/** `function TodayScreen({ initial }: ScreenProps<"TodayScreen">)` */
export interface ScreenProps<Name extends ScreenName> {
  initial: ScreenInitials[Name];
}
