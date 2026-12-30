import type { Actor, AuditAction } from "@/domain/audit";
import type { AgendaRules, Minutes, Practice, Slot, VisitKind } from "@/domain/scheduling/types";
import { capitalize, count, duration, longSlot, WEEKDAYS } from "./format";
import { tryAgainAt } from "./system";

type RuleField = Exclude<keyof AgendaRules, "weekHours" | "kinds" | "closesOnHolidays"> | "durationMinutes" | "modes";

const locked = (until: Minutes | null) => `Foram muitas tentativas. ${tryAgainAt(until)}.`;
const currentPassword = { wrong: "A senha de hoje não é essa. Confira e tente de novo.", locked };

/** Agenda e consultório. */
export const settings = {
  title: "Ajustes",
  loading: "Abrindo os ajustes",
  submit: "Salvar ajustes",
  saved: "Ajustes salvos.",
  unsaved: "Você mudou e ainda não salvou.",

  hours: {
    heading: "Horário de atendimento",
    /** Na ordem de `weekHours`: começa no domingo. */
    weekdays: WEEKDAYS.map(capitalize),
    closed: "Não atendo",
    start: "Das",
    end: "Às",
    add: "Outro período",
    /** No dia fechado: "outro" pediria um que já existisse. */
    openDay: "Atender neste dia",
    remove: "Tirar período",
  },

  visits: {
    heading: "Consultas",
    kinds: { first: "Primeira consulta", return: "Retorno" } satisfies Record<VisitKind, string>,
    duration: "Quanto dura",
    modes: "Como você atende",
    buffer: "Intervalo entre consultas",
    notice: "Antecedência para marcar",
    noticeHint: "Quem quiser antes disso fala com você.",
    changeNotice: "Prazo para mudar ou cancelar",
    changeNoticeHint: "Depois disso, o paciente fala com você.",
    horizon: "Agenda aberta por",
    horizonDays: (days: number) => count(days, "dia", "dias"),
    minutes: (minutes: Minutes) => (minutes === 0 ? "Sem intervalo" : duration(minutes)),
    holidays: "Fechar em feriado nacional",
  },

  practice: {
    heading: "Consultório",
    fields: {
      professionalName: "Seu nome",
      professionalCrn: "CRN",
      privacyContact: "Contato para pedidos sobre dados",
      city: "Cidade",
      address: "Endereço",
      meetingUrl: "Link da chamada",
      phone: "WhatsApp do consultório",
    } satisfies Record<keyof Practice, string>,
  },

  affected: (amount: number) =>
    amount === 1
      ? "1 consulta fica fora do horário novo e continua marcada."
      : `${amount} consultas ficam fora do horário novo e continuam marcadas.`,
  saveAnyway: "Salvar assim mesmo",
  keep: "Voltar",

  /** Só quando os dados moram no navegador. */
  restart: {
    open: "Recomeçar",
    question: "Apagar tudo e recomeçar? Não dá para desfazer.",
    confirm: "Apagar e recomeçar",
    keep: "Voltar",
  },

  /** `invalid` traz o campo: a frase certa vem de `invalid`, e esta é a do alto da tela. */
  errors: {
    invalid: "Falta acertar um ajuste. Corrija o que está marcado abaixo.",
    conflict: "Os ajustes mudaram em outra janela. O que você mexeu continua aqui: confira e salve de novo.",
  },
  invalid: {
    weekHours: "Confira este período: o fim vem depois do começo, sem cruzar com outro.",
    durationMinutes: "Escolha de 5 min a 8 horas.",
    modes: "Escolha pelo menos um jeito de atender.",
    bufferMinutes: "Escolha de 0 a 4 horas.",
    noticeMinutes: "Escolha até 30 dias.",
    changeNoticeMinutes: "Escolha até 30 dias.",
    horizonDays: "Escolha de 1 a 366 dias.",
    practice: "Confira este campo.",
  } satisfies Record<RuleField | "weekHours" | "practice", string>,
};

/** Senha, código, sessões e quem abriu o quê. */
export const security = {
  heading: "Segurança",

  password: {
    open: "Trocar a senha",
    current: "Senha de hoje",
    next: "Senha nova",
    nextHint: "Pelo menos 15 letras. Uma frase é fácil de lembrar.",
    submit: "Trocar a senha",
    done: "Senha trocada. Os outros aparelhos saíram.",
    errors: {
      ...currentPassword,
      weak: "Use pelo menos 15 letras, sem repetir a mesma 4 vezes e sem o nome do sistema.",
    },
  },

  /** Para trocar a senha esquecida sem depender de ninguém. */
  forgotten: {
    heading: "Se esquecer a senha",
    none: "Guarde 8 códigos. Um deles troca a senha sem precisar de ninguém.",
    some: (left: number) => `Você tem ${count(left, "código guardado", "códigos guardados")} para trocar a senha.`,
    withApp: "Seus códigos guardados também trocam a senha, junto com o do aplicativo.",
    create: "Fazer códigos",
    createAgain: "Fazer códigos novos",
    askPassword: "Continuar",
    why: "Cada um troca a senha uma vez. Os de antes não valem mais.",
    done: "Pronto. Guarde bem os códigos.",
    errors: currentPassword,
  },

  totp: {
    heading: "Código ao entrar",
    off: "Além da senha, pedir um código do seu celular.",
    on: "Ligado. A senha sozinha não abre o painel.",
    turnOn: "Ligar o código",
    askPassword: "Continuar",
    turnOff: "Desligar o código",
    scan: "Leia este QR com um aplicativo de códigos.",
    typeInstead: "Ou digite esta chave no aplicativo:",
    code: "Os 6 números do aplicativo",
    confirm: "Ligar",
    done: "Código ligado. Os outros aparelhos saíram.",
    turnedOff: "Código desligado. Os outros aparelhos saíram.",
    recovery: {
      title: "Guarde estes 8 códigos",
      hint: "Fora do celular. Só aparecem agora.",
      why: "Cada um abre o painel uma vez, se você perder o celular.",
      copy: "Copiar",
      copied: "Códigos copiados.",
      print: "Imprimir",
      finish: "Já guardei",
    },
    errors: {
      begin: currentPassword,
      confirm: { wrong: "Esse código não serviu. Espere o próximo e tente de novo.", locked },
      disable: { wrong: "Esse código não serviu. Nada mudou: espere o próximo e tente de novo.", locked },
    },
  },

  sessions: {
    heading: "Aparelhos conectados",
    current: "Este aparelho",
    assistant: "Assistente de IA",
    since: (slot: Slot) => `Desde ${longSlot(slot)}`,
    end: "Desconectar",
    endOthers: "Desconectar os outros",
    ended: "Pronto. Os outros saíram.",
  },

  access: {
    heading: "Últimos acessos",
    empty: "Nenhum acesso ainda.",
    actors: { patient: "Paciente", professional: "Você", system: "Sistema" } satisfies Record<Actor, string>,
    actions: {
      intake_read: "abriu as respostas",
      intake_pdf: "baixou o PDF",
      patient_read: "abriu a ficha",
      patient_updated: "corrigiu a ficha",
      link_renewed: "gerou outro link",
      answers_unlocked: "digitou os 4 números",
      signed_in: "entrou",
      summary_read: "viu o resumo em Hoje",
      summary_written: "mandou as respostas à IA",
      connector_added: "ligou um assistente de IA",
      measurement_removed: "apagou uma medida",
      password_changed: "trocou a senha",
      recovery_codes_created: "fez códigos de recuperação",
      second_factor_on: "ligou o código ao entrar",
      second_factor_off: "desligou o código ao entrar",
      patient_exported: "tirou uma cópia dos dados",
      patient_erased: "apagou os dados",
      patient_joined: "juntou duas fichas",
      patient_separated: "separou duas fichas",
    } satisfies Record<AuditAction, string>,
    denied: "não conseguiu",
  },

  /** Exportar e apagar não têm botão: quem faz é a pessoa que cuida do sistema. */
  dataRequests: "Paciente pediu cópia ou exclusão dos dados? Peça a quem cuida do sistema.",
};
