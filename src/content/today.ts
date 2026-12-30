import type { IntakeStatus } from "@/domain/intake/types";
import type { AppointmentStatus, Day, Minutes, Period, Slot } from "@/domain/scheduling/types";
import { atClock, capitalize, clock, count, dateOf, duration, longDay, shortSlot } from "./format";

/** A moldura do painel. */
export const staffShell = {
  navigation: "Painel",
  today: "Hoje",
  week: "Semana",
  patients: "Pacientes",
  notices: "Avisos",
  settings: "Ajustes",
  signOut: "Sair",
  signingOut: "Saindo",
  /** Só quando uma anotação ainda não chegou ao servidor. */
  unsavedNote: {
    question: "Uma anotação ainda não foi salva. Sair mesmo assim?",
    confirm: "Sair e perder a anotação",
    keep: "Ficar",
  },
  sessionEnded: "Por segurança, entre de novo para continuar.",
};

/** Em palavra, e não em cor. */
export const intakeStatusNames: Record<IntakeStatus, string> = {
  not_started: "Sem anamnese",
  draft: "Anamnese começada",
  sent: "Anamnese pronta",
};

/** Respondeu ao lembrete. */
export const saidComing = "Disse que vem";

export const statusNames: Record<Exclude<AppointmentStatus, "confirmed">, string> = {
  cancelled: "Cancelada",
  completed: "Veio",
  no_show: "Faltou",
};

export const ageText = (years: number) => (years === 0 ? "Menos de 1 ano" : count(years, "ano", "anos"));

type NewsChange = "booked" | "rescheduled" | "cancelled" | "intake_corrected";

export const today = {
  title: "Hoje",
  date: (day: Day) => capitalize(longDay(day)),
  loading: "Abrindo o dia",

  next: {
    heading: "Próxima consulta",
    now: "Agora",
    startsIn: (minutes: Minutes) =>
      minutes === 0 ? "agora" : minutes > 0 ? `em ${duration(minutes)}` : `começou há ${duration(-minutes)}`,
    alerts: "Atenção",
    noAlerts: "Nenhum ponto de atenção nas respostas.",
    alertsFrom: (day: Day) => `da anamnese de ${dateOf(day)}`,
    moreAlerts: (amount: number) => `Mais ${count(amount, "ponto", "pontos")} de atenção`,
    lastNote: "Última anotação",
    open: "Abrir consulta",
    askAnswers: "Pedir as respostas",
  },

  day: {
    heading: "O dia",
    free: ({ start, end }: Period) => `Livre das ${clock(start)} ${atClock(end)}`,
    blocked: (reason: string) => (reason ? `Bloqueado: ${reason}` : "Bloqueado"),
    now: "Agora",
    empty: "Nenhuma consulta hoje.",
    over: (next: Slot | null) =>
      next ? `As consultas de hoje acabaram. A próxima é ${shortSlot(next)}.` : "As consultas de hoje acabaram.",
    nothingAhead: "Nenhuma consulta marcada daqui para a frente.",
    /** Consultório novo: sem horário aberto, o paciente não acha vaga. */
    closed: "Diga em que horários você atende.",
    openHours: "Abrir os horários",
  },

  unresolved: {
    heading: "Quem veio?",
    came: "Veio",
    missed: "Faltou",
    restCame: "Os outros vieram",
    undo: "Desfazer",
  },

  news: {
    heading: "O que mudou",
    line: (change: NewsChange, slot: Slot) =>
      ({
        booked: `marcou ${shortSlot(slot)}`,
        rescheduled: `mudou para ${shortSlot(slot)}`,
        cancelled: `cancelou ${shortSlot(slot)}`,
        intake_corrected: "corrigiu as respostas",
      })[change],
  },
};
