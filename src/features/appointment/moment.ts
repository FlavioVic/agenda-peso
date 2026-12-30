import type { Instant, Minutes, PatientAppointment, Slot } from "@/application/contracts";
import { endsAt, startsAt } from "@/domain/scheduling/appointment";
import { slotAt } from "@/domain/scheduling/time";
import type { StageState } from "@/features/stage";

/** A chamada abre um pouco antes: cedo o bastante para testar o som, tarde o bastante para não esperar sozinho. */
export const CALL_OPENS_BEFORE: Minutes = 15;
/** Só se fala do prazo quando ele está chegando. */
const LIMIT_IS_NEAR = 2 * 24 * 60;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const minutesBetween = (from: Instant, to: Instant) => (Date.parse(to) - Date.parse(from)) / MINUTE;

export interface Coming {
  name: "coming";
  /** Dias de calendário, e não de 24 horas: a uma da manhã, a consulta das nove é hoje. */
  days: number;
  minutes: Minutes;
  hasStarted: boolean;
  canChange: boolean;
  /** Até quando dá para mudar, quando isso já importa. */
  limit: Slot | null;
  isCallOpen: boolean;
  intake: PatientAppointment["intake"];
}

export type Moment = Coming | { name: "past" | "cancelled" | "cancelled_by_practice" };

/** Em que pé está a consulta agora. O relógio decide de novo a cada minuto, sem perguntar ao servidor. */
export function momentOf(appointment: PatientAppointment, now: Instant): Moment {
  const { status, mode, day, changeUntil, cancelledByPractice } = appointment;
  if (status === "cancelled") return { name: cancelledByPractice ? "cancelled_by_practice" : "cancelled" };
  // Com algo já combinado, a consulta acabou, mesmo que a hora dela ainda não.
  if (status !== "confirmed" || appointment.agreement || now >= endsAt(appointment)) return { name: "past" };

  const minutes = Math.ceil(minutesBetween(now, startsAt(appointment)));
  const hasStarted = minutes <= 0;
  const canChange = appointment.canChange && !hasStarted && now <= changeUntil;
  return {
    name: "coming",
    days: Math.round((Date.parse(day) - Date.parse(slotAt(now).day)) / DAY),
    minutes,
    hasStarted,
    canChange,
    limit: canChange && minutesBetween(now, changeUntil) <= LIMIT_IS_NEAR ? slotAt(changeUntil) : null,
    isCallOpen: mode === "online" && minutes <= CALL_OPENS_BEFORE,
    intake: hasStarted ? "closed" : appointment.intake,
  };
}

export type MainAction = "join" | "map" | "talk" | "calendar" | "start" | "resume" | "review";

const ANSWERS = { not_started: "start", draft: "resume", sent: "review" } as const;

/** O que a pessoa mais precisa fazer agora. Em retorno, responder nunca vem primeiro. */
export function mainActionOf({ kind, meetingUrl, place }: PatientAppointment, moment: Coming): MainAction {
  if (moment.isCallOpen) return meetingUrl ? "join" : "talk";
  if (moment.hasStarted) return place ? "map" : "talk";
  if (kind === "return") return "calendar";
  return moment.intake === "closed" ? "talk" : ANSWERS[moment.intake];
}

/** A luz é a da hora marcada. Sem consulta, o peso sai da agenda; passada, o sol já baixou. */
export function stageFor({ start }: PatientAppointment, { name }: Moment): StageState {
  if (name === "coming") return { scene: "booked", minutes: start };
  return { scene: "booking", minutes: name === "past" ? LAST_SUN : start };
}
const LAST_SUN: Minutes = 18 * 60;
