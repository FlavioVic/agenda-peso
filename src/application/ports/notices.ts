import type { NoticeKind, NoticeStatus, PatientNoticeKind, StaffNoticeKind } from "@/domain/notices/types";
import type { Instant } from "@/domain/scheduling/types";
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
  postpone(id: string, dueAt: Instant): Promise<void>;
}

/** Só escreve para o nutricionista: por aqui não há como mandar mensagem a paciente. Lança se não conseguir. */
export interface Mailer {
  send(mail: { subject: string; text: string }): Promise<void>;
}
