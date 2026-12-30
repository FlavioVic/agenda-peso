/**
 * Os erros esperados de cada método. São listas, e não só tipos, para que os testes percorram todas:
 * cada código precisa de um caso que o provoque e de uma frase na tela.
 */
export const PATIENT_ERRORS = {
  book: ["slot_taken", "invalid_name", "invalid_phone", "invalid_visit", "too_many"],
  reschedule: ["slot_taken", "too_late", "not_found"],
  cancel: ["too_late", "not_found"],
  replaceLink: ["needs_unlock", "not_found"],
  unlockAnswers: ["wrong", "locked"],
  intake: ["needs_unlock", "closed", "not_found"],
  acceptConsent: ["stale_version", "closed"],
  saveDraft: ["conflict", "consent_missing", "closed"],
  submitIntake: ["invalid", "conflict", "consent_missing", "closed"],
} as const;

export const STAFF_ERRORS = {
  signIn: ["wrong", "locked"],
  /** `invalid` traz em `fieldId` o que falta sobre quem atende. */
  firstAccess: ["wrong", "weak", "locked", "invalid"],
  createAppointment: ["slot_taken", "past_midnight", "invalid_name", "invalid_phone", "not_found"],
  /** `too_late` é só hora nova que já passou. */
  reschedule: ["slot_taken", "past_midnight", "not_found", "too_late"],
  setStatus: ["not_found", "too_late", "too_early"],
  createBlock: ["conflicts", "invalid_period"],
  saveSettings: ["invalid", "conflict"],
  /** `already_exists` traz `existingId`. */
  updatePatient: ["not_found", "invalid_name", "invalid_phone", "already_exists"],
  /** Há prontuário a guardar, ou uma consulta que já passou e ninguém disse se a pessoa veio. */
  erasePatient: ["kept_record", "unresolved_visit", "not_found"],
  inviteBack: ["not_found", "stale"],
  joinPatients: ["not_found"],
  separatePatient: ["not_found"],
  addMeasurements: ["invalid", "not_found"],
  removeMeasurement: ["not_found"],
  saveNote: ["conflict"],
  /** `stale`: a consulta ainda não começou, ou marcaram que a pessoa faltou. */
  saveAgreement: ["conflict", "stale"],
  prepareMessage: ["not_found", "stale"],
  sendNow: ["not_found", "stale"],
  beginTotp: ["wrong", "locked"],
  confirmTotp: ["wrong", "locked"],
  disableTotp: ["wrong", "locked"],
  changePassword: ["wrong", "weak", "locked"],
  createRecoveryCodes: ["wrong", "locked"],
  /** `wrong` traz em `fieldId` qual dos dois códigos não serviu. */
  recoverPassword: ["wrong", "weak", "locked"],
  connectorRequest: ["invalid"],
  allowConnector: ["invalid"],
} as const;

/** `PatientError<"cancel">` é `"too_late" | "not_found"`. */
export type PatientError<Method extends keyof typeof PATIENT_ERRORS> = (typeof PATIENT_ERRORS)[Method][number];
export type StaffError<Method extends keyof typeof STAFF_ERRORS> = (typeof STAFF_ERRORS)[Method][number];
