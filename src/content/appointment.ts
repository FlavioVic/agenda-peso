import type { Day, Minutes, Mode, Slot, VisitKind } from "@/domain/scheduling/types";
import { kindNames, modeNames } from "./booking";
import { atClock, capitalize, clock, count, duration, longDay, longSlot, shortSlot, spokenSlot } from "./format";
import { tryAgainAt } from "./system";

const OPEN_FROM_WHATSAPP = "Abra pelo link que está no seu WhatsApp";

/** Minha consulta: tudo o que se resolve pelo link, sem senha. */
export const appointment = {
  title: "Sua consulta",
  when: (slot: Slot) => capitalize(longSlot(slot)),
  /** Minutos para uma consulta de hoje; dias inteiros para as outras. */
  startsIn: ({ days, minutes }: { days: number; minutes: Minutes }) => {
    if (minutes <= 0) return "É agora";
    if (days === 0) return minutes <= 90 ? `Começa em ${duration(minutes)}` : "É hoje";
    return days === 1 ? "É amanhã" : `Faltam ${days} dias`;
  },
  hours: (start: Minutes, end: Minutes) => `Das ${clock(start)} ${atClock(end)}`,
  withWhom: (professionalName: string) => `Com ${professionalName}`,
  /** Quem marca para a família abre mais de uma no mesmo celular: o nome diz qual é esta. */
  whose: (firstName: string, kind: VisitKind, mode: Mode) =>
    `${kindNames[kind]} de ${firstName}, ${modeNames[mode].toLowerCase()}`,
  type: (kind: VisitKind, mode: Mode) => `${kindNames[kind]}, ${modeNames[mode].toLowerCase()}`,
  openMap: "Abrir no mapa",

  call: {
    join: "Entrar na chamada",
    soon: (minutesBefore: Minutes) => `A chamada abre aqui ${duration(minutesBefore)} antes.`,
    missing: "Peça o link da chamada ao consultório.",
  },

  answers: {
    start: "Responder agora",
    startHint: (questions: number) => `${count(questions, "pergunta", "perguntas")}. A consulta vale sem elas.`,
    resume: "Continuar respondendo",
    sendPart: "Mandar o que já respondi",
    review: "Rever respostas",
    sent: (professionalName: string) => `${professionalName} já recebeu suas respostas.`,
    anythingNew: "Mudou alguma coisa na sua saúde?",
  },

  talk: "Falar com o consultório",
  talkMessage: (slot: Slot) => `Oi! É sobre a minha consulta de ${spokenSlot(slot)}.`,
  changeMessage: (slot: Slot) => `Oi! Preciso mudar a minha consulta de ${spokenSlot(slot)}.`,
  changeUntil: (limit: Slot) => `Dá para mudar ou cancelar até ${spokenSlot(limit)}.`,
  tooLate: "Está perto da hora. Para mudar, fale com o consultório.",

  link: {
    /** O que se faz uma vez ou nunca. */
    more: "Guardar ou trocar o link",
    saveToWhatsapp: "Guardar no meu WhatsApp",
    copy: "Copiar o link",
    copied: "Link copiado",
    share: "Compartilhar",
    addToCalendar: "Pôr no calendário",
  },

  reschedule: {
    open: "Mudar o horário",
    title: "Qual horário fica melhor?",
    from: (slot: Slot) => `Por enquanto: ${spokenSlot(slot)}.`,
    submit: (slot: Slot) => `Mudar para ${shortSlot(slot)}`,
    submitting: "Mudando",
    keep: "Deixar como está",
    done: (slot: Slot) => `Pronto. Agora é ${spokenSlot(slot)}.`,
    empty: "Sem outra vaga nos próximos dias. Fale com o consultório.",
    errors: {
      slot_taken: "Alguém marcou essa hora antes. Escolha outra.",
      too_late: "Está perto da hora. Para mudar, fale com o consultório.",
      not_found: `${OPEN_FROM_WHATSAPP}.`,
    },
  },

  cancel: {
    open: "Cancelar",
    question: (firstName: string, slot: Slot) => `Cancelar a consulta de ${firstName}, ${spokenSlot(slot)}?`,
    confirm: "Cancelar a consulta",
    submitting: "Cancelando",
    keep: "Deixar marcada",
    done: "Consulta cancelada",
    errors: {
      too_late: "Está perto da hora. Para cancelar, fale com o consultório.",
      not_found: `${OPEN_FROM_WHATSAPP}.`,
    },
  },

  cancelled: { title: "Consulta cancelada", bookAnother: "Marcar outra" },
  cancelledByPractice: {
    title: "O consultório precisou cancelar",
    was: (slot: Slot) => `Era ${spokenSlot(slot)}.`,
    pickAnother: "Escolher outro horário",
  },
  /** Igual para quem veio e para quem não veio. */
  past: { title: "Essa consulta já passou. Quer marcar outra?", bookAnother: "Marcar outra" },
  /** Depois da consulta, quando o nutricionista escreveu o que ficou combinado. */
  agreed: {
    title: "O que vocês combinaram",
    from: (day: Day) => `Na consulta de ${longDay(day)}.`,
    open: "Ver os combinados",
    unlock: "Para ver o que vocês combinaram",
    bookAnother: "Marcar outra consulta",
  },
  /** Link errado, vencido ou nenhum: a frase é a mesma, para não dizer se existe consulta. */
  noLink: { title: OPEN_FROM_WHATSAPP, hint: "Não achou? Peça outro ao consultório." },
  offline: "Sem internet. É assim que estava da última vez que você abriu.",

  unlock: {
    title: "Para abrir suas respostas",
    digits: "Os 4 últimos números do WhatsApp usado para marcar",
    submit: "Abrir minhas respostas",
    submitting: "Abrindo",
    errors: {
      wrong: "Não são esses. Tente os do WhatsApp de quem marcou para você.",
      /** Sem hora: só o consultório destrava. */
      locked: (until: Minutes | null) =>
        until === null
          ? "Para abrir, fale com o consultório."
          : `Vamos dar uma pausa. ${tryAgainAt(until)} ou fale com o consultório.`,
    },
  },

  hide: {
    open: "Esconder minhas respostas neste aparelho",
    question: "Esconder agora? Para ver de novo, digite os 4 números.",
    confirm: "Esconder",
    keep: "Deixar à vista",
    done: "Pronto. Suas respostas estão escondidas.",
  },

  wrongPerson: {
    open: "Mandei o link para a pessoa errada",
    question: "Trocar o link? O antigo deixa de abrir para todo mundo.",
    confirm: "Trocar o link",
    keep: "Deixar como está",
    done: "Link trocado. Guarde o novo.",
    errors: {
      needs_unlock: "Antes, abra suas respostas com os 4 números.",
      not_found: `${OPEN_FROM_WHATSAPP}.`,
    },
  },
};

/** O arquivo de calendário. Sem dizer de que é a consulta: o aviso aparece na tela bloqueada. */
export const calendarText = {
  summary: "Consulta",
  cancelled: "Consulta cancelada",
  online: "On-line",
  alarm: "Consulta em 2 horas",
  fileName: "consulta.ics",
};
