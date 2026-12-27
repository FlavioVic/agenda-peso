import type { Day, Minutes, Period, Slot } from "@/domain/scheduling/types";
import { atClock, capitalize, clock, count, dateOf, datedSlot, duration, longDay, longSlot, shortSlot } from "./format";

/** Semana, encaixe, remarcar e bloquear. */
export const agenda = {
  title: "Semana",
  loading: "Abrindo a semana",
  range: (first: Day, last: Day) =>
    first.slice(0, 7) === last.slice(0, 7)
      ? `${dateOf(first).split(" ")[0]} a ${dateOf(last)}`
      : `${dateOf(first)} a ${dateOf(last)}`,
  previous: "Semana anterior",
  next: "Próxima semana",
  current: "Esta semana",
  day: (day: Day) => capitalize(longDay(day)),
  emptyDay: "Dia livre.",
  closedDay: "Sem atendimento.",
  insideBlock: "Dentro de um bloqueio",
  now: "Agora",

  fitIn: {
    open: "Encaixar",
    openAt: (slot: Slot) => `Encaixar ${shortSlot(slot)}`,
    title: "Quem você vai encaixar?",
    search: "Nome ou WhatsApp",
    newPatient: "Paciente novo",
    name: "Nome do paciente",
    phone: "WhatsApp",
    submit: (slot: Slot) => `Marcar ${shortSlot(slot)}`,
    done: (patientName: string, slot: Slot) => `${patientName}: ${longSlot(slot)}.`,
    /** Entra assim mesmo: isto só avisa. */
    crosses: {
      hours: "Fora do seu horário de atendimento.",
      buffer: (minutes: Minutes) => `Encosta em outra consulta, sem os ${duration(minutes)} de intervalo.`,
      block: "Em cima de um bloqueio.",
    },
    collides: "Já tem consulta nessa hora. Escolha outra.",
    errors: {
      slot_taken: "Já tem consulta nessa hora. Escolha outra: o nome e o WhatsApp continuam aqui.",
      past_midnight: "Essa consulta passaria da meia-noite. Escolha uma hora mais cedo.",
      invalid_name: "Escreva o nome do paciente.",
      invalid_phone: "Confira o WhatsApp: DDD e número, como 11 91234-5678.",
      not_found: "Essa ficha não existe mais. Procure de novo ou escreva o nome e o WhatsApp.",
    },
  },

  reschedule: {
    open: "Remarcar",
    title: (patientName: string) => `Remarcar ${patientName}`,
    from: (slot: Slot) => `Era ${longSlot(slot)}.`,
    to: (slot: Slot) => `Fica ${longSlot(slot)}.`,
    submit: (slot: Slot) => `Mudar para ${datedSlot(slot)}`,
    /** Muda e já abre a mensagem, no mesmo toque. */
    submitAndTell: "Mudar e avisar",
    submitOnly: "Mudar sem avisar",
    keep: "Deixar como está",
    done: (slot: Slot) => `Agora é ${longSlot(slot)}.`,
    errors: {
      slot_taken: "Já tem consulta nessa hora. Escolha outra.",
      past_midnight: "Essa consulta passaria da meia-noite. Escolha uma hora mais cedo.",
      not_found: "Essa consulta não existe mais. Volte para a agenda.",
      too_late: "Essa hora já passou. Escolha outra.",
    },
  },

  block: {
    open: "Bloquear",
    title: "O que você quer bloquear?",
    quick: { afternoon: "Hoje à tarde", tomorrow: "Amanhã", other: "Outro período" },
    fromDay: "Do dia",
    toDay: "Até o dia",
    start: "Das",
    end: "Às",
    wholeDay: "O dia inteiro",
    reason: "Motivo",
    reasonHint: "Só você vê.",
    reasonExample: "Congresso",
    affected: (amount: number) =>
      amount === 1
        ? "1 consulta cai nesse período e continua marcada."
        : `${amount} consultas caem nesse período e continuam marcadas.`,
    submit: "Bloquear",
    done: "Ninguém marca nesse período.",
    tellThem: "Falta avisar estas pessoas:",
    tell: "Avisar",
    /** Para quem ouve: numa lista, "Avisar" sozinho não diz quem. */
    tellWhom: (name: string) => `Avisar ${name}`,
    remove: "Desbloquear",
    holiday: (name: string) => `Feriado: ${name}`,
    period: ({ start, end }: Period) => `Das ${clock(start)} ${atClock(end)}`,
    errors: {
      conflicts: "Alguém marcou nesse período agora há pouco. Veja quem é antes de bloquear.",
      invalid_period: "O fim precisa vir depois do começo. Confira os dias e as horas.",
    },
  },

  amount: (visits: number) => count(visits, "consulta", "consultas"),
};
