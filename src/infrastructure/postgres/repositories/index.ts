import type { Repositories } from "@/application/ports";
import { createAccountRepository } from "./account";
import { createAppointmentRepository } from "./appointments";
import { createAuditRepository } from "./audit";
import { createBlockRepository } from "./blocks";
import { createConsentRepository } from "./consents";
import { createDraftRepository } from "./drafts";
import { createIntakeRepository } from "./intakes";
import { createMeasurementRepository } from "./measurements";
import { createAgreementRepository, createNoteRepository } from "./notes";
import { createNoticeRepository } from "./notices";
import { createPatientRepository } from "./patients";
import type { Scope } from "./scope";
import { createSessionRepository } from "./sessions";
import { createSettingsRepository } from "./settings";
import { createAccessTokenRepository } from "./tokens";

export const createRepositories = (scope: Scope): Repositories => ({
  appointments: createAppointmentRepository(scope),
  blocks: createBlockRepository(scope),
  settings: createSettingsRepository(scope),
  patients: createPatientRepository(scope),
  measurements: createMeasurementRepository(scope),
  notes: createNoteRepository(scope),
  agreements: createAgreementRepository(scope),
  intakes: createIntakeRepository(scope),
  drafts: createDraftRepository(scope),
  consents: createConsentRepository(scope),
  tokens: createAccessTokenRepository(scope),
  account: createAccountRepository(scope),
  sessions: createSessionRepository(scope),
  notices: createNoticeRepository(scope),
  audit: createAuditRepository(scope),
});
