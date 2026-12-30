import type { NoticeUrgency, PatientNoticeKind } from "@/domain/notices/types";
import type { Day, Slot } from "@/domain/scheduling/types";
import { capitalize, count, longDay, longSlot, nearDay, recentSlot, spokenSlot } from "./format";

export interface VisitMessage extends Slot {
  /** Só o primeiro nome: a mensagem aparece na tela bloqueada. */
  patientFirstName: string;
  professionalName: string;
  link: string;
  /** Primeira consulta ainda sem as respostas. Em retorno é sempre falso. */
  asksAnswers: boolean;
}

/** Quem veio e não marcou a volta. Não depende de consulta nenhuma, e não diz de que ela foi. */
export const inviteMessage = (invite: Pick<VisitMessage, "patientFirstName" | "professionalName" | "link">) =>
  message(invite, "Vamos marcar o seu retorno?", `É só escolher o dia e a hora por aqui:\n${invite.link}`);

/** Uma ideia por parágrafo, e o link no fim da linha dele, para o aplicativo não juntar pontuação. */
const message = (
  { patientFirstName, professionalName }: Pick<VisitMessage, "patientFirstName" | "professionalName">,
  ...paragraphs: string[]
) => [`Oi, ${patientFirstName}. Aqui é ${professionalName}. ${paragraphs[0]}`, ...paragraphs.slice(1)].join("\n\n");

/**
 * As que saem sozinhas. O WhatsApp só entrega a quem não escreveu antes um texto que a Meta já aprovou, com lugares para
 * o que muda. `npm run whatsapp:templates` manda estes para aprovação: mudou aqui, precisa aprovar de novo.
 */
export const automaticMessages: Record<
  PatientNoticeKind,
  { body: string; buttons?: Record<"coming" | "change", string> }
> = {
  booked: {
    body: "Oi, {{nome}}. Aqui é o consultório de {{profissional}}. Sua consulta está marcada: {{quando}}.\n\nGuarde este link para ver, mudar ou cancelar: {{link}}\n\nMensagem automática.",
  },
  reminder: {
    body: "Oi, {{nome}}. Aqui é o consultório de {{profissional}}. Lembrete da sua consulta: {{quando}}.\n\nPara ver o que falta ou mudar o horário: {{link}}\n\nMensagem automática.",
    buttons: { coming: "Eu vou", change: "Preciso mudar" },
  },
  rescheduled: {
    body: "Oi, {{nome}}. Aqui é o consultório de {{profissional}}. Sua consulta mudou. Agora é {{quando}}.\n\nPara ver, mudar ou cancelar: {{link}}\n\nMensagem automática.",
  },
  cancelled: {
    body: "Oi, {{nome}}. Aqui é o consultório de {{profissional}}. A consulta de {{quando}}, foi cancelada.\n\nPara escolher outro horário: {{link}}\n\nMensagem automática.",
  },
  link: {
    body: "Oi, {{nome}}. Aqui é o consultório de {{profissional}}. Este é o link da sua consulta: {{quando}}.\n\nPor ele você vê, muda ou cancela: {{link}}\n\nMensagem automática.",
  },
  missed: {
    body: "Oi, {{nome}}. Aqui é o consultório de {{profissional}}. A consulta de {{quando}}, não deu certo.\n\nPara escolher outro horário: {{link}}\n\nMensagem automática.",
  },
  agreed: {
    body: "Oi, {{nome}}. Aqui é o consultório de {{profissional}}. O que ficou combinado na consulta de {{quando}}, está no seu link: {{link}}\n\nMensagem automática.",
  },
};

/** O que volta a quem respondeu. */
export const automaticReplies = {
  coming: (slot: Slot) => `Combinado. Sua consulta é ${spokenSlot(slot)}.`,
  change: (link: string) => `Para mudar ou cancelar, abra o seu link:\n${link}`,
  /** Ninguém lê este número. Calar faria a pessoa esperar por uma resposta que não vem. */
  other: (phone: string | null) =>
    `Este número só manda avisos, e ninguém lê as mensagens daqui. Fale com o consultório${phone ? `: ${phone}` : ""}.`,
};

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
  agreed: (visit) =>
    message(
      visit,
      `Anotei o que combinamos na consulta de ${longDay(visit.day)}.`,
      `Para ver, abra o link e digite os 4 últimos números do seu WhatsApp:\n${visit.link}`,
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
  agreed: "Mandar os combinados",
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
    agreed: "Mandar os combinados",
  } satisfies Record<PatientNoticeKind, string>,
  visit: (slot: Slot) => capitalize(longSlot(slot)),
  sendOn: (day: Day, today: Day) => `Mandar ${nearDay(day, today)}`,
  open: "Abrir no WhatsApp",
  openFor: (patientName: string) => `Abrir no WhatsApp a mensagem para ${patientName}`,
  blocked: "O WhatsApp não abriu. Copie a mensagem e cole na conversa.",
  copy: "Copiar a mensagem",
  copied: "Mensagem copiada",
  didYouSend: "Mandou?",
  /** Quem volta mais tarde não lembra de ter aberto. */
  openedAndSent: "Você abriu a conversa. Mandou?",
  sent: "Mandei",
  notYet: "Ainda não",
  dismiss: "Dispensar",
  dismissed: "Aviso dispensado",
  undo: "Desfazer",
  stale: "Um aviso saiu da lista: a consulta mudou.",
  empty: "Nenhum aviso para mandar.",
  automatic: {
    automatic: "As mensagens saem sozinhas, das 8h às 20h.",
    simulated: "Envio de teste: nenhuma mensagem chega ao telefone de ninguém.",
    empty: "Nada parado. As próximas saem sozinhas.",
    waiting: (amount: number) => `Ainda vão ${count(amount, "mensagem", "mensagens")}`,
    /** Onde antes havia um botão de mandar. */
    goes: {
      booked: "A confirmação vai sozinha.",
      reminder: "O lembrete vai sozinho.",
      rescheduled: "O aviso da mudança vai sozinho.",
      cancelled: "O aviso vai sozinho.",
      link: "O link vai sozinho.",
      missed: "Amanhã a pessoa recebe o link para remarcar.",
      agreed: "Os combinados vão sozinhos.",
    } satisfies Record<PatientNoticeKind, string>,
    /** Já tentou e o WhatsApp não aceitou. */
    stuck: "Esta não saiu sozinha. Se tiver pressa, mande por aqui.",
    sent: "Já foram",
    sentAt: (slot: Slot, today: Day) => recentSlot(slot, today),
    moreSent: (amount: number) => `Ver mais ${amount}`,
    /** O que é cada uma, para quem só confere. */
    names: {
      booked: "Confirmação",
      reminder: "Lembrete",
      rescheduled: "Mudança de horário",
      cancelled: "Cancelamento",
      link: "Link da consulta",
      missed: "Convite para remarcar",
      agreed: "Combinados",
    } satisfies Record<PatientNoticeKind, string>,
  },
  due: (amount: number) => `${count(amount, "aviso", "avisos")} para mandar`,
};
