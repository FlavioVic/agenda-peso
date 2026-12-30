import type { IntakeStatus } from "@/domain/intake/types";
import type { Day, Minutes, Slot } from "@/domain/scheduling/types";
import { atClock, capitalize, count, datedSlot, fullDate, longSlot, shortSlot } from "./format";

/** A consulta aberta no painel. */
export const visit = {
  title: "Consulta",
  when: (slot: Slot) => capitalize(longSlot(slot)),
  loading: "Abrindo a consulta",
  seePatient: "Ver a ficha",
  call: "Entrar na chamada",
  whatsapp: "Conversar no WhatsApp",
  notFound: "Essa consulta não existe mais.",

  /** O que a IA escreveu. O título já diz de quem é o texto. */
  summary: {
    title: "Resumo feito por IA",
    check: "Confira nas respostas antes de usar.",
    points: "Juntando as respostas",
    questions: "Vale perguntar",
  },

  report: {
    alerts: "Atenção",
    noAlerts: "Nenhum ponto de atenção nas respostas.",
    figures: "Números",
    topics: "Perguntar",
    changes: "O que a pessoa corrigiu",
    guardian: (name: string) => `Responsável: ${name}`,
    sentAt: (slot: Slot) => `Mandou ${longSlot(slot)}`,
    unanswered: (labels: string[]) => `Não respondeu: ${labels.map((label) => label.toLowerCase()).join(", ")}`,
    notAnswered: "Não respondeu",
    missing: {
      not_started: "Ainda não começou a responder.",
      draft: "Começou a responder e ainda não mandou.",
      sent: "",
    } satisfies Record<IntakeStatus, string>,
    older: (version: number, slot: Slot) => `Versão ${version}, ${longSlot(slot)}`,
    olderHeading: "Versões anteriores",
    pdf: "Baixar PDF",
  },

  previous: {
    heading: (day: Day) => `Consulta de ${fullDate(day)}`,
    noNote: "Sem anotação.",
    agreed: "Ficou combinado",
  },

  note: {
    label: "Anotações",
    saving: "Salvando",
    savedAt: (minutes: Minutes) => `Salvo ${atClock(minutes)}`,
    unsaved: "Ainda não salvou. O texto está guardado neste aparelho.",
    recovered: "Este pedaço não tinha sido salvo. Confira e continue.",
    conflict: {
      title: "Você escreveu em dois lugares",
      here: "Escrito aqui",
      there: "Escrito no outro",
      keepBoth: "Juntar os dois",
      keepThis: "Ficar com este",
    },
    errors: { conflict: "Você também escreveu em outro aparelho. Os dois textos estão aqui: escolha." },
  },

  agreement: {
    title: "Combinados",
    write: "Anotar o que combinaram",
    change: "Mudar",
    close: "Fechar",
    label: "O que ficou combinado",
    hint: "Um por linha. O paciente lê pelo link dele.",
    example: "Uma fruta no lanche da tarde",
    left: (letters: number) =>
      letters >= 0 ? `Cabem mais ${count(letters, "letra", "letras")}` : `Passou ${count(-letters, "letra", "letras")}`,
    save: "Salvar combinados",
    saved: "Salvo. O paciente já pode ler.",
    removed: "Combinados apagados.",
    recovered: "Este pedaço não tinha sido salvo. Confira e salve.",
    errors: {
      conflict: "Atualize a página: os combinados mudaram em outro aparelho. O seu texto continua aqui.",
      stale: "Atualize a página: a consulta mudou em outro lugar.",
    },
  },

  outcome: {
    came: "Veio",
    missed: "Faltou",
    undo: "Desfazer",
    missedWithNote: "Você escreveu uma anotação nesta consulta. Marcar que faltou?",
    confirmMissed: "Marcar que faltou",
    keep: "Voltar",
    errors: {
      not_found: "Essa consulta não existe mais. Volte para a agenda.",
      too_late: "Essa consulta já terminou ou mudou em outro lugar. Abra de novo para ver como está.",
      too_early: "A consulta ainda não começou. Marque depois da hora.",
    },
  },

  cancel: {
    open: "Cancelar consulta",
    question: (patientName: string, slot: Slot) => `Cancelar a consulta de ${patientName}, ${shortSlot(slot)}?`,
    confirm: "Cancelar consulta",
    keep: "Deixar marcada",
  },

  followUp: {
    open: "Marcar retorno",
    after: (days: number) => `Em ${days} dias`,
    sameTime: "Mesma hora",
    submit: (slot: Slot) => `Marcar ${datedSlot(slot)}`,
    done: (slot: Slot) => `Retorno marcado: ${longSlot(slot)}.`,
    empty: "Nenhuma hora livre nesse dia. Escolha outro.",
  },

  link: {
    copy: "Copiar o link",
    copied: "Link copiado",
    wrongPerson: "Mandou para a pessoa errada?",
    renew: "Gerar outro link",
    question: "Gerar outro link? Os antigos deixam de abrir.",
    keep: "Deixar como está",
    done: "Link novo pronto. Os antigos não abrem mais.",
    locked: "As respostas travaram. Mandar outro link",
  },
};
