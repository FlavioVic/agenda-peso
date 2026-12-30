import type {
  AccessToken,
  Account,
  AppointmentChange,
  AuditEntry,
  Consent,
  Draft,
  IntakeVersion,
  Measurement,
  NewAppointment,
  NewNotice,
  NewPatient,
  Note,
  Sealed,
  StaffSessionRecord,
  StoredSettings,
  StoredSummary,
} from "@/application/ports";
import { initialSettings } from "@/application/shared/initial-settings";
import type { Actor } from "@/domain/audit";
import type { NoticeStatus } from "@/domain/notices/types";
import type { AppointmentStatus, Block, Instant } from "@/domain/scheduling/types";

/** Cada lista faz o papel de uma tabela e guarda a ordem de chegada. Só cabe aqui o que vira JSON sem perda. */
export interface MemoryState {
  account: AccountRow;
  recoveryCodes: { hash: string; usedAt: Instant | null }[];
  sessions: SessionRow[];
  settings: StoredSettings;
  blocks: BlockRow[];
  holidayYears: number[];
  patients: PatientRow[];
  appointments: AppointmentRow[];
  changes: ChangeRow[];
  tokens: TokenRow[];
  consents: Consent[];
  intakes: SealedRow<IntakeVersion, "answers">[];
  summaries: SealedRow<StoredSummary, "summary">[];
  drafts: SealedRow<Draft, "answers">[];
  notes: SealedRow<Note, "text">[];
  agreements: SealedRow<Note, "text">[];
  measurements: MeasurementRow[];
  notices: NoticeRow[];
  audit: AuditEntry[];
}

/** O registro sem os campos secretos, que ficam juntos e cifrados em `sealed`. */
export type SealedRow<Item, Secret extends keyof Item> = Omit<Item, Secret> & { sealed: Sealed };

export interface AccountRow extends Omit<Account, "totpSecret" | "pendingTotpSecret"> {
  totpSecret: Sealed | null;
  pendingTotpSecret: Sealed | null;
}

export interface SessionRow extends StaffSessionRecord {
  endedAt: Instant | null;
}

export interface BlockRow extends Block {
  /** Nula nos feriados, que ninguém cria tocando num botão. */
  idempotencyKey: string | null;
}

/** Os três campos opcionais faltam no que foi gravado antes de existirem. */
export interface PatientRow extends NewPatient {
  calledAt?: Instant;
  mergedInto?: string | null;
  erased?: boolean;
}

export type MeasurementRow = SealedRow<Measurement, "value" | "method"> & {
  idempotencyKey: string;
  movedFrom?: string | null;
};

export interface AppointmentRow extends NewAppointment {
  status: AppointmentStatus;
  cancelledBy: Actor | null;
  sequence: number;
  comingSequence: number | null;
  /** De que ficha veio, quando duas foram juntadas. */
  movedFrom?: string | null;
  createdAt: Instant;
}

export interface ChangeRow extends Omit<AppointmentChange, "appointment"> {
  appointmentId: string;
}

export interface TokenRow extends AccessToken {
  revokedAt: Instant | null;
}

export interface NoticeRow extends NewNotice {
  status: NoticeStatus;
  statusAt: Instant | null;
  attempts: number;
  leasedUntil: Instant | null;
}

const BEGINNING: Instant = "1970-01-01T00:00:00.000Z";

/** O consultório antes de alguém preencher os ajustes: ninguém atende, ninguém entra. */
export const emptyState = (): MemoryState => ({
  account: {
    passwordHash: "",
    totpSecret: null,
    pendingTotpSecret: null,
    lastTotpStep: null,
    devicesValidFrom: BEGINNING,
  },
  recoveryCodes: [],
  sessions: [],
  settings: { ...initialSettings(), revision: 0 },
  blocks: [],
  holidayYears: [],
  patients: [],
  appointments: [],
  changes: [],
  tokens: [],
  consents: [],
  intakes: [],
  summaries: [],
  drafts: [],
  notes: [],
  agreements: [],
  measurements: [],
  notices: [],
  audit: [],
});
