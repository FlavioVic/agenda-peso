import { book } from "./booking/book";
import { appointment, cancel, reschedule } from "./booking/change";
import { bookingOptions, rescheduleOptions } from "./booking/options";
import { lockAnswers, privateLink, replaceLink, unlockAnswers } from "./booking/private-link";
import type { PatientGateway } from "./contracts";
import { intake, saveDraft, submitIntake } from "./intake/answer";
import { acceptConsent } from "./intake/consent";
import type { Dependencies, PatientSession } from "./ports";

export { calendarFile } from "./booking/calendar-file";
export { openPrivateLink } from "./booking/private-link";

/** O que o paciente pode fazer. O mesmo código responde no servidor e na demonstração. */
export const createPatientUseCases = (deps: Dependencies, session: PatientSession): PatientGateway => ({
  bookingOptions: bookingOptions(deps, session),
  book: book(deps, session),
  appointment: appointment(deps, session),
  rescheduleOptions: rescheduleOptions(deps, session),
  reschedule: reschedule(deps, session),
  cancel: cancel(deps, session),
  privateLink: privateLink(deps, session),
  replaceLink: replaceLink(deps, session),
  calendarHref: () => deps.links.calendar(),
  unlockAnswers: unlockAnswers(deps, session),
  lockAnswers: lockAnswers(deps, session),
  intake: intake(deps, session),
  acceptConsent: acceptConsent(deps, session),
  saveDraft: saveDraft(deps, session),
  submitIntake: submitIntake(deps, session),
});
