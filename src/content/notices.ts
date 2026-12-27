import type { NoticeUrgency, PatientNoticeKind } from "@/domain/notices/types";
import type { Day, Slot } from "@/domain/scheduling/types";
import { capitalize, count, longDay, longSlot, nearDay, spokenSlot } from "./format";

export interface VisitMessage extends Slot {
  /** Só o primeiro nome: a mensagem aparece na tela bloqueada. */
  patientFirstName: string;
  professionalName: string;
  link: string;
  /** Primeira consulta ainda sem as respostas. Em retorno é sempre falso. */
  asksAnswers: boolean;
}

/** Uma ideia por parágrafo, e o link no fim da linha dele, para o aplicativo não juntar pontuação. */
const message = ({ patientFirstName, professionalName }: VisitMessage, ...paragraphs: string[]) =>
  [`Oi, ${patientFirstName}. Aqui é ${professionalName}. ${paragraphs[0]}`, ...paragraphs.slice(1)].join("\n\n");

/** Quem aperta enviar é quem atende: o texto fala como essa pessoa falaria. Nenhum diz de que é a consulta. */
export const patientMessages: Record<PatientNoticeKind, (visit: VisitMessage) => string> = {
  booked: (visit) =>
    message(
      visit,
      `Sua consulta está marcada: ${spokenSlot(visit)}.`,
      `Guarde este link para mudar ou cancelar${visit.asksAnswers ? ", e para responder a algumas perguntas antes" : ""}:\n${visit.link}`,
    ),
  reminder: (visit) =>
    message(
      visit,
      `Lembrete da sua consulta: ${spokenSlot(visit)}.`,
      `${visit.asksAnswers ? "Para responder às perguntas ou mudar o horário" : "Se precisar mudar o horário"}:\n${visit.link}`,
      "Pode responder aqui mesmo se vem.",
    ),
  rescheduled: (visit) =>
    message(visit, `Sua consulta mudou. Agora é ${spokenSlot(visit)}.`, `Para ver, mudar ou cancelar:\n${visit.link}`),
  cancelled: (visit) =>
    message(visit, `A consulta de ${spokenSlot(visit)}, foi cancelada.`, `Para escolher outro horário:\n${visit.link}`),
  link: (visit) =>
    message(
      visit,
      `Este é o link da sua consulta: ${spokenSlot(visit)}.`,
      `Por ele você ${visit.asksAnswers ? "responde às perguntas, muda ou cancela" : "muda ou cancela"}:\n${visit.link}`,
    ),
  missed: (visit) =>
    message(
      visit,
      `Nossa consulta de ${longDay(visit.day)}, não deu certo. Quer outro horário?`,
      `Pode me responder aqui ou marcar pelo link:\n${visit.link}`,
    ),
};

const nearChanges = {
  booked: {
    subject: (slot: Slot) => `Nova consulta: ${longSlot(slot)}`,
    text: (slot: Slot) => `O paciente marcou consulta para ${spokenSlot(slot)}.`,
  },
  // A hora nova pode ser de outro mês: o que mexe no dia é a antiga.
  rescheduled: {
    subject: (slot: Slot) => `Consulta mudou para ${longSlot(slot)}`,
    text: (slot: Slot) => `O paciente mudou a consulta, e a hora antiga ficou livre. Agora é ${spokenSlot(slot)}.`,
  },
  cancelled: {
    subject: (slot: Slot) => `Consulta cancelada: ${longSlot(slot)}`,
    text: (slot: Slot) => `O paciente cancelou a consulta de ${spokenSlot(slot)}, e a hora ficou livre.`,
  },
};

/** E-mail a quem atende. Sem nome: o assunto aparece na tela bloqueada, e e-mail passa por muitos lugares. */
export function nearChangeMail({ type, link, ...slot }: Slot & { type: keyof typeof nearChanges; link: string }) {
  const { subject, text } = nearChanges[type];
  return { subject: subject(slot), text: `${text(slot)}\n\nVeja na agenda:\n${link}` };
}

/** O botão que abre a mensagem pronta, no lugar em que a ação aconteceu. */
export const messageActions: Record<PatientNoticeKind, string> = {
  booked: "Mandar a confirmação",
  reminder: "Mandar o lembrete",
  rescheduled: "Avisar da mudança",
  cancelled: "Avisar que cancelou",
  link: "Mandar o link",
  missed: "Oferecer outro horário",
};

export const messageErrors = {
  not_found: "Essa consulta não existe mais. Volte para a agenda.",
  stale: "Essa mensagem não serve mais: a consulta mudou. Abra a consulta para ver como está.",
};

export const notices = {
  title: "Avisos",
  loading: "Abrindo os avisos",
  groups: { overdue: "Atrasados", today: "Hoje", later: "Depois" } satisfies Record<NoticeUrgency, string>,
  later: (amount: number) => `Depois, ${count(amount, "aviso", "avisos")}`,
  /** Por que a mensagem está na fila. */
  reasons: {
    booked: "Confirmar que está marcado",
    reminder: "Lembrar da consulta",
    rescheduled: "Contar o horário novo",
    cancelled: "Contar que foi cancelada",
    link: "Mandar o link",
    missed: "Oferecer outro horário",
  } satisfies Record<PatientNoticeKind, string>,
  visit: (slot: Slot) => capitalize(longSlot(slot)),
  sendOn: (day: Day, today: Day) => `Mandar ${nearDay(day, today)}`,
  open: "Abrir no WhatsApp",
  openFor: (patientName: string) => `Abrir no WhatsApp a mensagem para ${patientName}`,
  blocked: "O WhatsApp não abriu. Copie a mensagem e cole na conversa.",
  copy: "Copiar a mensagem",
  copied: "Mensagem copiada",
  didYouSend: "Mandou?",
  sent: "Mandei",
  notYet: "Ainda não",
  dismiss: "Dispensar",
  dismissed: "Aviso dispensado",
  undo: "Desfazer",
  stale: "Um aviso saiu da lista: a consulta mudou.",
  empty: "Nenhum aviso para mandar.",
  due: (amount: number) => `${count(amount, "aviso", "avisos")} para mandar`,
};
