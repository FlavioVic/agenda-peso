import type { AccessTokenRepository, AccountRepository, SessionRepository } from "./access";
import type { AppointmentRepository, BlockRepository, SettingsRepository } from "./agenda";
import type { AuditRepository } from "./audit";
import type { ConsentRepository, DraftRepository, IntakeRepository } from "./intake";
import type { NoticeRepository } from "./notices";
import type { MeasurementRepository, NoteRepository, PatientRepository } from "./patients";

/** Todos enxergam a mesma transação e um profissional só, escolhido na montagem. */
export interface Repositories {
  appointments: AppointmentRepository;
  blocks: BlockRepository;
  settings: SettingsRepository;
  patients: PatientRepository;
  measurements: MeasurementRepository;
  /** Só o nutricionista lê. */
  notes: NoteRepository;
  /** O paciente também lê. */
  agreements: NoteRepository;
  intakes: IntakeRepository;
  drafts: DraftRepository;
  consents: ConsentRepository;
  tokens: AccessTokenRepository;
  account: AccountRepository;
  sessions: SessionRepository;
  notices: NoticeRepository;
  audit: AuditRepository;
}

/**
 * Tudo o que `work` grava vale junto ou não vale: se ele lança ou devolve um `Result` com `ok: false`,
 * nada fica. O que precisa sobreviver a uma recusa, como a linha da trilha, vai em outro `run`.
 */
export interface UnitOfWork {
  run<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;
  /** Igual a `run`, uma por vez. Quem confere um horário e depois grava decide sobre a agenda como ela está. */
  changeAgenda<T>(work: (repositories: Repositories) => Promise<T>): Promise<T>;
}
