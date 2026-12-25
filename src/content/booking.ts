import type { Day, Minutes, Mode, Slot, VisitKind } from "@/domain/scheduling/types";
import { capitalize, count, duration, longDay, longSlot, shortSlot, spokenSlot } from "./format";

export const kindNames: Record<VisitKind, string> = { first: "Primeira consulta", return: "Retorno" };
export const modeNames: Record<Mode, string> = { in_person: "Presencial", online: "On-line" };

/** Marcar: a hora, depois quem vem, depois o que fica combinado. */
export const booking = {
  meta: (professionalName: string) => ({
    title: `Marque sua consulta com ${professionalName}`,
    description: "Escolha o dia e a hora. Não precisa criar senha.",
  }),

  time: {
    title: (professionalName: string) => `Marque sua consulta com ${professionalName}`,
    byline: ({ crn, city }: { crn: string; city: string }) => `${crn}, ${city}`,
    /** Nomes dos grupos, para quem ouve a tela. */
    groups: { kind: "Tipo de consulta", mode: "Presencial ou on-line", days: "Dia", times: "Hora" },
    periods: { morning: "Manhã", afternoon: "Tarde", evening: "Noite" },
    lasts: (minutes: Minutes) => `Dura ${duration(minutes)}`,
    day: (day: Day) => capitalize(longDay(day)),
    dayWithoutTimes: (day: Day) => `${capitalize(longDay(day))}, sem vaga`,
    earlierDays: "Dias antes",
    laterDays: "Mais dias",
    next: "Continuar",
    pickTime: "Escolha uma hora",
    today: "Precisa de hoje? Fale com o consultório",
    /** Já escrita na conversa que se abre. */
    todayMessage: "Oi! Vocês têm horário para hoje?",
    empty: "Sem vaga por aqui nos próximos dias. Fale com o consultório.",
    loading: "Abrindo a agenda",
  },

  person: {
    /** A escolha é o título: a pessoa confere sem ler mais nada. */
    title: (slot: Slot) => capitalize(longSlot(slot)),
    changeTime: "Mudar",
    changeTimeName: "Mudar o dia ou a hora",
    name: "Nome de quem vai se consultar",
    nameExample: "Ana Souza",
    phone: "WhatsApp para os avisos",
    phoneExample: "11 91234-5678",
    privacy: "Como usamos seus dados",
    submit: (slot: Slot) => `Marcar ${shortSlot(slot)}`,
    submitting: "Marcando",
  },

  errors: {
    slot_taken: "Alguém marcou essa hora antes. Escolha outra: o nome e o WhatsApp já estão preenchidos.",
    invalid_name: "Escreva nome e sobrenome.",
    invalid_phone: "Confira o WhatsApp: DDD e número, como 11 91234-5678.",
    invalid_visit: "A agenda mudou enquanto você escolhia. Escolha o dia e a hora de novo.",
    too_many: "Não deu para marcar por aqui agora. Fale com o consultório.",
  },
  offline: "Sem internet. O que você escreveu está aqui: toque de novo quando ela voltar.",

  booked: {
    title: "Está marcado. Não precisa confirmar.",
    when: (slot: Slot) => capitalize(longSlot(slot)),
    keepLink: "Guarde o link. É por ele que você muda ou cancela.",
    saveToWhatsapp: "Guardar no meu WhatsApp",
    /** O que a pessoa manda para ela mesma. */
    noteToSelf: ({ professionalName, link, ...slot }: Slot & { professionalName: string; link: string }) =>
      `Minha consulta com ${professionalName}: ${spokenSlot(slot)}.\n\nPara ver, mudar ou cancelar:\n${link}`,
    copyLink: "Copiar o link",
    linkCopied: "Link copiado",
    addToCalendar: "Pôr no calendário",
    answer: "Responder agora",
    answerHint: (questions: number) =>
      `${count(questions, "pergunta", "perguntas")} sobre saúde e rotina. São opcionais.`,
    /** Retorno: ninguém responde tudo outra vez. */
    anythingNew: "Mudou alguma coisa na sua saúde?",
  },
};
