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
  Settings,
  StaffSessionRecord,
} from "@/application/ports";
import type { Actor } from "@/domain/audit";
import type { NoticeStatus } from "@/domain/notices/types";
import type { AppointmentStatus, Block, Instant } from "@/domain/scheduling/types";

/** Cada lista faz o papel de uma tabela e guarda a ordem de chegada. Só cabe aqui o que vira JSON sem perda. */
export interface MemoryState {
  account: AccountRow;
  recoveryCodes: { hash: string; usedAt: Instant | null }[];
  sessions: SessionRow[];
  settings: Settings;
  blocks: Block[];
  holidayYears: number[];
  patients: NewPatient[];
  appointments: AppointmentRow[];
  changes: ChangeRow[];
  tokens: TokenRow[];
  consents: Consent[];
  intakes: SealedRow<IntakeVersion, "answers">[];
  drafts: SealedRow<Draft, "answers">[];
  notes: SealedRow<Note, "text">[];
  measurements: SealedRow<Measurement, "value" | "method">[];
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

export interface AppointmentRow extends NewAppointment {
  status: AppointmentStatus;
  cancelledBy: Actor | null;
  sequence: number;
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
  settings: {
    rules: {
      weekHours: [[], [], [], [], [], [], []],
      kinds: {
        first: { durationMinutes: 60, modes: ["in_person", "online"] },
        return: { durationMinutes: 30, modes: ["in_person", "online"] },
      },
      bufferMinutes: 0,
      noticeMinutes: 1440,
      changeNoticeMinutes: 1440,
      horizonDays: 60,
      closesOnHolidays: true,
    },
    practice: {
      professionalName: "",
      professionalCrn: "",
      privacyContact: "",
      city: "",
      address: null,
      meetingUrl: null,
      phone: null,
    },
  },
  blocks: [],
  holidayYears: [],
  patients: [],
  appointments: [],
  changes: [],
  tokens: [],
  consents: [],
  intakes: [],
  drafts: [],
  notes: [],
  measurements: [],
  notices: [],
  audit: [],
});
