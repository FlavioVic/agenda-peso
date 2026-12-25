import type { FieldId } from "@/domain/intake/fields";
import type { Slot } from "@/domain/scheduling/types";
import { capitalize, longSlot } from "./format";

export { intakeOptions } from "./intake-options";
export {
  allergyReactionStep,
  intakeFields,
  intakeScreens,
  medicationHint,
  suspectedFoodsLabel,
} from "./intake-questions";

/** Tudo o que não é pergunta: andar, sair, salvar, mandar e corrigir. */
export const intake = {
  /** Na aba e no histórico do aparelho, que outra pessoa pode ver. */
  title: "Antes da consulta",
  loading: "Abrindo suas respostas",
  progress: (current: number, total: number) => `${current} de ${total}`,
  back: "Voltar",
  next: "Continuar",
  discuss: "Falar na consulta",
  send: (professionalName: string) => `Mandar para ${professionalName}`,
  sending: "Mandando",

  date: { day: "Dia", month: "Mês", year: "Ano" },
  units: { weight: "kg", height: "cm" },
  /** Um toque que escreve a palavra no campo: em branco é outra coisa. */
  nothing: "Nada",
  /** Uma vez só, em `day`: toma o lugar da dica quando a pessoa entra no primeiro campo. */
  dictation: "Dá para falar em vez de digitar: microfone do teclado.",

  leave: {
    open: "Sair",
    question: "Quer parar por aqui?",
    later: "Continuar depois",
    sendPart: "Mandar o que já respondi",
    keepGoing: "Ficar aqui",
  },

  saving: {
    now: "Salvando",
    done: "Salvo",
    waiting: "Ainda não salvou. Pode continuar: salva quando a internet voltar.",
  },

  done: {
    title: (professionalName: string) => `Pronto. ${professionalName} recebeu suas respostas.`,
    when: (slot: Slot) => capitalize(longSlot(slot)),
    review: "Rever respostas",
    seeAppointment: "Ver minha consulta",
  },

  review: {
    title: "Suas respostas",
    /** O que a pessoa deixou para falar é um combinado, e não um buraco. */
    leftForVisit: "Vamos falar na consulta",
    editable: "Toque numa resposta para mudar. Vale até a hora da consulta.",
    change: (question: string) => `Mudar: ${question}`,
    send: "Mandar o que mudou",
    unchanged: "Voltar para a consulta",
  },

  errors: {
    needs_unlock: "Antes, digite os 4 últimos números do WhatsApp usado para marcar.",
    closed: "As perguntas fecharam: a consulta já começou ou foi cancelada. Veja como ela está.",
    not_found: "Abra pelo link que está no seu WhatsApp.",
    conflict: "Você também respondeu em outro lugar. Confira se está tudo certo aqui antes de continuar.",
    consent_missing: "Falta aceitar o uso das suas respostas. Aceite para continuar.",
    invalid: "Falta acertar esta resposta antes de mandar.",
  },

  /** Por campo: o que falta e o que não serve. */
  problems: {
    goals: { missing: "Marque pelo menos um." },
    birthDate: { missing: "Escreva dia, mês e ano.", invalid: "Confira a data: dia, mês e ano com 4 números." },
    guardianName: { missing: "Falta o responsável.", invalid: "Escreva o nome do responsável." },
    sexAtBirth: { missing: "Escolha uma das três." },
    weight: { invalid: "Confira o número. Vale com vírgula." },
    height: { invalid: "Confira a altura, como 165 ou 1,65." },
    takesMedication: { missing: "Escolha sim ou não." },
    allergy: { missing: "Escolha uma das três." },
    allergyFoods: { missing: "Marque uma comida." },
    otherAllergyFood: { missing: "Escreva que comida é." },
  } satisfies Partial<Record<FieldId, { missing?: string; invalid?: string }>>,
};
