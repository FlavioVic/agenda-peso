export { createWaker, type Database, openDatabase } from "./client";
export { DatabaseError } from "./errors";
export {
  ensureProfessional,
  erasePatient,
  type ErasureOutcome,
  type ErasureReason,
  findProfessionalId,
  type PurgeReport,
  purgeExpired,
} from "./maintenance";
export { resealBatch } from "./reseal";
export { rateLimits } from "./schema";
export { createUnitOfWork } from "./unit-of-work";
