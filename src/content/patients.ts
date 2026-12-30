import type { Day, Slot } from "@/domain/scheduling/types";
import { count, dateOf, fullDate, longSlot } from "./format";

export const patients = {
  title: "Pacientes",
  loading: "Abrindo os pacientes",
  search: "Nome ou WhatsApp",
  clearSearch: "Limpar a busca",
  amount: (found: number) => count(found, "paciente", "pacientes"),
  empty: "Nenhum paciente ainda. Quem marcar aparece aqui.",
  notFound: (query: string) => `Ninguém com “${query}”. Tente só o primeiro nome.`,
  next: (slot: Slot) => `Próxima: ${longSlot(slot)}`,
  lastVisit: (day: Day) => `Veio em ${fullDate(day)}`,
  /** O que separa a lista. */
  show: "Quem mostrar",
  everyone: "Todos",
  withoutReturn: (amount: number) => `Sem retorno marcado, ${amount}`,
  nobodyWithoutReturn: "Todo mundo que veio já tem retorno marcado.",
  neverCame: "Ainda não veio",
};

/** Chamar de volta quem veio e não marcou. */
export const invite = {
  call: "Chamar",
  callOf: (name: string) => `Chamar ${name} no WhatsApp`,
  callForReturn: "Chamar para o retorno",
  /** Só se sabe que a conversa abriu, e não se a mensagem saiu. */
  calledOn: (day: Day, today: Day) => `Você abriu a conversa ${day === today ? "hoje" : `em ${dateOf(day)}`}`,
  errors: {
    not_found: "Essa ficha não existe mais. Atualize a página.",
    stale: "Essa pessoa já marcou. Atualize a página para ver.",
  },
};

export const patient = {
  title: "Paciente",
  loading: "Abrindo a ficha",
  next: "Próxima consulta",
  noNext: "Nenhuma consulta marcada.",
  book: "Marcar consulta",
  samePhone: (name: string) => `Mesmo WhatsApp: ${name}`,
  duplicate: "Mesmo nome e WhatsApp de uma ficha sua",

  /** Duas fichas da mesma pessoa. */
  join: {
    open: "É a mesma pessoa",
    question: (name: string) => `Juntar a ficha de ${name} nesta?`,
    detail: "As consultas e as medidas dela vêm para cá.",
    confirm: "Juntar as fichas",
    keep: "Voltar",
    joinedWith: (name: string) => `Juntada com a ficha de ${name}`,
    undo: "Separar",
    errors: { not_found: "Atualize a página: uma das fichas mudou em outro lugar." },
  },

  /** O que a pessoa pode pedir sobre os próprios dados. */
  whole: {
    heading: "Dados do paciente",
    copy: "Baixar uma cópia de tudo",
    erase: "Apagar o cadastro",
    question: (name: string) => `Apagar tudo de ${name}? Não dá para desfazer.`,
    alsoCancels: "A consulta marcada é cancelada, e a hora volta a ficar livre.",
    confirm: "Apagar tudo",
    keep: "Deixar como está",
    keptUntil: (day: Day) => `O prontuário precisa ficar guardado até ${fullDate(day)}.`,
    unresolved: "Para apagar, marque antes se a pessoa veio na consulta que passou.",
    errors: {
      kept_record: "Volte para a ficha: há prontuário, e ele precisa ficar guardado.",
      unresolved_visit: "Marque antes se a pessoa veio na consulta que passou.",
      not_found: "Essa ficha não existe mais. Volte para pacientes.",
    },
  },

  history: {
    heading: "Consultas",
    empty: "Nenhuma consulta antes desta.",
    /** A primeira é a que a pessoa mandou. As outras são ela mesma corrigindo. */
    answers: (version: number, day: Day) => `${version === 1 ? "Respostas de" : "Corrigidas em"} ${dateOf(day)}`,
    noAnswers: "Sem respostas.",
    agreed: "Ficou combinado",
  },

  changes: {
    heading: "O que mudou nas respostas",
    line: ({ label, before, after }: { label: string; before: string | null; after: string | null }) =>
      `${label}: antes ${before ?? "sem resposta"}, agora ${after ?? "sem resposta"}`,
  },

  edit: {
    open: "Corrigir nome ou WhatsApp",
    name: "Nome",
    phone: "WhatsApp",
    phoneHint: "Trocar o número fecha os links que já saíram.",
    submit: "Salvar correção",
    keep: "Deixar como está",
    done: "Ficha corrigida.",
    openOther: "Abrir a outra ficha",
    joinOther: "Juntar as duas",
    errors: {
      not_found: "Essa ficha não existe mais. Volte para pacientes.",
      invalid_name: "Escreva o nome do paciente.",
      invalid_phone: "Confira o WhatsApp: DDD e número, como 11 91234-5678.",
      already_exists: "Já existe uma ficha com esse nome e WhatsApp. Abra a outra para continuar.",
    },
  },
};

/** Serve à ficha e à consulta aberta. Nenhuma palavra aqui diz se o número é bom ou ruim. */
export const measures = {
  heading: "Medidas",
  empty: "Nenhuma medida ainda.",
  add: "Anotar medidas",
  day: "Dia",
  method: "Como mediu",
  methodExample: "Bioimpedância",
  submit: "Salvar medidas",
  keep: "Voltar",
  done: "Medidas salvas.",
  chart: (measure: string) => `${measure} ao longo do tempo`,
  point: (value: string, day: Day) => `${value}, ${fullDate(day)}`,
  methodChanged: (method: string) => `Daqui em diante: ${method}`,
  removeOpen: "Apagar",
  removeQuestion: (value: string, day: Day) => `Apagar ${value} de ${fullDate(day)}?`,
  removeConfirm: "Apagar medida",
  removed: "Medida apagada.",
  errors: {
    add: {
      invalid: "Confira o número: esse valor não parece possível.",
      not_found: "Essa ficha não existe mais. Volte para pacientes.",
    },
    remove: { not_found: "Essa medida já tinha sido apagada. Atualize a página." },
  },
};
