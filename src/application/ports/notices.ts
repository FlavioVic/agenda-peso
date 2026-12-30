import type { NoticeKind, NoticeStatus, PatientNoticeKind, ReplyIntent, StaffNoticeKind } from "@/domain/notices/types";
import type { Instant, Slot } from "@/domain/scheduling/types";
import type { AppointmentRecord } from "./agenda";

export interface NewNotice {
  id: string;
  /** Identifica o fato que gerou o aviso. */
  key: string;
  kind: NoticeKind;
  appointmentId: string;
  dueAt: Instant;
}

export interface NoticeRecord extends Omit<NewNotice, "appointmentId"> {
  appointment: AppointmentRecord;
  status: NoticeStatus;
  attempts: number;
}

export interface SentNotice extends NoticeRecord {
  sentAt: Instant;
}

/** Chave repetida é ignorada, e o aviso nasce na mesma transação do fato que o gerou. */
export interface NoticeRepository {
  enqueue(notices: NewNotice[]): Promise<void>;
  find(id: string): Promise<NoticeRecord | null>;
  findOpen(appointmentId: string, kind: PatientNoticeKind): Promise<NoticeRecord | null>;
  /** Pendentes e preparados que vão ao paciente, do mais antigo para o mais novo. */
  openForPatients(): Promise<NoticeRecord[]>;
  setStatus(id: string, status: NoticeStatus, at: Instant): Promise<void>;
  /** Descarta os que ainda não saíram, porque o fato mudou. */
  dismissOpen(appointmentId: string, kinds: NoticeKind[], at: Instant): Promise<void>;
  /** Dois despachantes nunca recebem o mesmo aviso: ele fica reservado até `leaseUntil` e soma uma tentativa. */
  claim(options: {
    kinds: StaffNoticeKind[];
    now: Instant;
    leaseUntil: Instant;
    limit: number;
  }): Promise<NoticeRecord[]>;
  /**
   * O mesmo para avisos escolhidos um a um. Só devolve os que conseguiu reservar: some da resposta o que outro
   * despachante já segura e o que deixou de estar pendente.
   */
  reserve(ids: string[], options: { now: Instant; leaseUntil: Instant }): Promise<NoticeRecord[]>;
  /** Os que já foram ao paciente, do mais novo para o mais velho. */
  sentSince(at: Instant): Promise<SentNotice[]>;
  postpone(id: string, dueAt: Instant): Promise<void>;
}

/** Só escreve para o nutricionista. Quem fala com paciente é `Messenger`. Lança se não conseguir. */
export interface Mailer {
  send(mail: { subject: string; text: string }): Promise<void>;
}

export interface PatientMessage extends Slot {
  /** Volta para nós se o WhatsApp aceitar a mensagem e depois não conseguir entregar. */
  noticeId: string;
  appointmentId: string;
  kind: PatientNoticeKind;
  phone: string;
  patientFirstName: string;
  professionalName: string;
  link: string;
}

/** O canal que manda sozinho. Sem ele, a mensagem fica pronta e uma pessoa aperta enviar. */
export interface Messenger {
  /** Vitrine: anota como enviada e não manda nada, porque o número digitado pode ser de qualquer um. */
  isSimulated: boolean;
  /** Lança se o WhatsApp não aceitar. */
  send(message: PatientMessage): Promise<void>;
  /** Texto livre, que o WhatsApp só deixa mandar a quem escreveu nas últimas 24 horas. */
  reply(message: { phone: string; text: string }): Promise<void>;
}

/** O que o paciente mandou de volta. */
export interface PatientReply {
  /** O do WhatsApp. O mesmo recado chega mais de uma vez. */
  id: string;
  phone: string;
  /** Tocou num botão da mensagem, que já diz de qual consulta ela falava. */
  button: { intent: ReplyIntent; appointmentId: string } | null;
  /** Vazio em áudio, foto e figurinha. */
  text: string;
}
