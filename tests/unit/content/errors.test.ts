import { expect, test } from "vitest";
import { PATIENT_ERRORS, STAFF_ERRORS } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { appointment } from "@/content/appointment";
import { booking } from "@/content/booking";
import { connector } from "@/content/connector";
import { consent } from "@/content/consent";
import { intake } from "@/content/intake";
import { messageErrors } from "@/content/notices";
import { invite, measures, patient } from "@/content/patients";
import { security, settings } from "@/content/settings";
import { signIn } from "@/content/sign-in";
import { visit } from "@/content/visit";
import { FIELDS } from "@/domain/intake/fields";
import { SCREENS } from "@/domain/intake/questions";

type Phrases = Record<string, string | ((until: number | null) => string)>;

/** Onde mora a frase de cada método. Método novo no contrato não compila sem uma linha aqui. */
const patientErrors: Record<keyof typeof PATIENT_ERRORS, Phrases> = {
  book: booking.errors,
  reschedule: appointment.reschedule.errors,
  cancel: appointment.cancel.errors,
  replaceLink: appointment.wrongPerson.errors,
  unlockAnswers: appointment.unlock.errors,
  intake: intake.errors,
  acceptConsent: consent.errors,
  saveDraft: intake.errors,
  submitIntake: intake.errors,
};
const staffErrors: Record<keyof typeof STAFF_ERRORS, Phrases> = {
  signIn: signIn.errors,
  firstAccess: signIn.first.errors,
  createAppointment: agenda.fitIn.errors,
  reschedule: agenda.reschedule.errors,
  setStatus: visit.outcome.errors,
  createBlock: agenda.block.errors,
  saveSettings: settings.errors,
  updatePatient: patient.edit.errors,
  erasePatient: patient.whole.errors,
  inviteBack: invite.errors,
  joinPatients: patient.join.errors,
  separatePatient: patient.join.errors,
  addMeasurements: measures.errors.add,
  removeMeasurement: measures.errors.remove,
  saveNote: visit.note.errors,
  saveAgreement: visit.agreement.errors,
  prepareMessage: messageErrors,
  sendNow: messageErrors,
  connectorRequest: connector.errors,
  allowConnector: connector.errors,
  beginTotp: security.totp.errors.begin,
  confirmTotp: security.totp.errors.confirm,
  disableTotp: security.totp.errors.disable,
  changePassword: security.password.errors,
  createRecoveryCodes: security.forgotten.errors,
  recoverPassword: signIn.recover.errors,
};

const listCodes = (codes: Record<string, readonly string[]>, phrases: Record<string, Phrases>) =>
  Object.entries(codes).flatMap(([method, list]) =>
    list.map((code) => ({ method, code, phrase: phrases[method]?.[code] })),
  );

/** O verbo que diz o que fazer agora. */
const WHAT_TO_DO =
  /(?<!\p{L})(?:abra|aceite|acertar|atualize|confira|corrija|digite|escolha|escreva|espere|fale|leia|marque|peça|procure|tente|use|veja|volte)(?!\p{L})/iu;

test.each([...listCodes(PATIENT_ERRORS, patientErrors), ...listCodes(STAFF_ERRORS, staffErrors)])(
  "$method, $code: diz o que houve e o que fazer",
  ({ phrase }) => {
    expect(phrase).toBeDefined();
    const texts = typeof phrase === "function" ? [phrase(645), phrase(null)] : [phrase];
    for (const text of texts) expect(text).toMatch(WHAT_TO_DO);
  },
);

test("toda pergunta obrigatória diz o que falta, e todo número e data diz como se escreve", () => {
  const problems: Record<string, { missing?: string; invalid?: string } | undefined> = intake.problems;
  const questions = SCREENS.flatMap((screen) => screen.questions);
  const required = questions.filter((question) => question.required).map(({ id }) => id);
  expect(required.length).toBeGreaterThan(5);
  expect(required.filter((id) => !problems[id]?.missing)).toEqual([]);
  const typed = questions.filter(({ id }) => ["number", "date"].includes(FIELDS[id].kind)).map(({ id }) => id);
  expect(typed.filter((id) => !problems[id]?.invalid)).toEqual([]);
});
