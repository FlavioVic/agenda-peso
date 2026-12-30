import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const FOLDER = resolve(import.meta.dirname, "../../../src/content");
/** Peças de outros arquivos: as frases das duas de `intake` saem por ele. */
const HELPERS = ["format", "intake-options", "intake-questions"];

/** Nomes compridos de propósito: a frase precisa caber com eles. */
export const PROFESSIONAL = "Maria Aparecida de Albuquerque Cavalcanti";
export const PATIENT = "Maximiliano";
export const PATIENT_FULL_NAME = "Maria Antonieta de Albuquerque";
/** O dia mais comprido de escrever. */
export const SLOT = { day: "2027-02-22", start: 10 * 60 + 30 };
export const LINK = `https://agenda.consultorio-de-exemplo.com.br/c#${"a".repeat(43)}`;
export const RESPONSIBLE = {
  professionalName: "Marina Lopes",
  professionalCrn: "CRN-3 00000",
  privacyContact: "privacidade@exemplo.com.br",
  city: "São Paulo",
};

const { day } = SLOT;
const patient = PATIENT_FULL_NAME;
const visits = [true, false].map((asksAnswers) => [
  { ...SLOT, patientFirstName: PATIENT, professionalName: PROFESSIONAL, link: LINK, asksAnswers },
]);
const mails = (["booked", "rescheduled", "cancelled"] as const).map((type) => [{ ...SLOT, type, link: LINK }]);
const amounts = [[1], [2]];
const slot = [[SLOT]];
const name = [[PROFESSIONAL]];
const until = [[645], [null]];
const labels = [[["Sono"]], [["Sono", "Atividade física"]]];
const report = [[{ label: "Sono", before: null, after: "Bom" }], [{ label: "Sono", before: "Bom", after: null }]];

/** Com que valores chamar cada frase que leva dado. Frase nova sem exemplo aqui faz o teste falhar. */
const samples: Record<string, unknown[][]> = {
  "agenda.agenda.amount": amounts,
  "agenda.agenda.block.affected": amounts,
  "agenda.agenda.block.holiday": [["Tiradentes"]],
  "agenda.agenda.block.period": [[{ start: 540, end: 750 }]],
  "agenda.agenda.block.tellWhom": [["Ana Paula Ribeiro"]],
  "agenda.agenda.day": [[day]],
  "agenda.agenda.fitIn.crosses.buffer": [[15]],
  "agenda.agenda.fitIn.done": [[patient, SLOT]],
  "agenda.agenda.fitIn.openAt": slot,
  "agenda.agenda.fitIn.submit": slot,
  "agenda.agenda.range": [
    ["2027-01-11", "2027-01-15"],
    ["2027-02-26", "2027-03-01"],
  ],
  "agenda.agenda.reschedule.done": slot,
  "agenda.agenda.reschedule.from": slot,
  "agenda.agenda.reschedule.submit": slot,
  "agenda.agenda.reschedule.to": slot,
  "agenda.agenda.reschedule.title": [[patient]],
  "appointment.appointment.agreed.from": [[day]],
  "appointment.appointment.answers.sent": name,
  "appointment.appointment.answers.startHint": [[1], [11]],
  "appointment.appointment.call.soon": [[15]],
  "appointment.appointment.cancel.question": [[PATIENT, SLOT]],
  "appointment.appointment.cancelledByPractice.was": slot,
  "appointment.appointment.changeMessage": slot,
  "appointment.appointment.changeUntil": slot,
  "appointment.appointment.hours": [[630, 690]],
  "appointment.appointment.reschedule.done": slot,
  "appointment.appointment.reschedule.from": slot,
  "appointment.appointment.reschedule.submit": slot,
  "appointment.appointment.startsIn": [
    [{ days: 0, minutes: 0 }],
    [{ days: 0, minutes: 40 }],
    [{ days: 0, minutes: 300 }],
    [{ days: 1, minutes: 900 }],
    [{ days: 5, minutes: 7200 }],
  ],
  "appointment.appointment.talkMessage": slot,
  "appointment.appointment.whose": [[PATIENT, "first", "in_person"]],
  "appointment.appointment.type": [["first", "online"]],
  "appointment.appointment.unlock.errors.locked": until,
  "appointment.appointment.when": slot,
  "appointment.appointment.withWhom": name,
  "booking.booking.booked.answerHint": [[1], [11]],
  "booking.booking.booked.noteToSelf": [[{ ...SLOT, professionalName: PROFESSIONAL, link: LINK }]],
  "booking.booking.booked.when": slot,
  "booking.booking.meta": name,
  "booking.booking.person.submit": slot,
  "booking.booking.person.title": slot,
  "booking.booking.time.byline": [[{ crn: "CRN-3 00000", city: "São Paulo" }]],
  "booking.booking.time.day": [[day]],
  "booking.booking.time.dayWithoutTimes": [[day]],
  "booking.booking.time.title": name,
  "connector.connector.asks": [["Claude"]],
  "connector.connector.goesTo": [["claude.ai"]],
  "connector.connectorTools.instructions": [[day]],
  "consent.consent.forWhom": [[{ patientFirstName: PATIENT, day }]],
  "consent.consentText": [[RESPONSIBLE]],
  "consent.fullConsent": [[RESPONSIBLE]],
  "consent.shortConsent": [[RESPONSIBLE]],
  "intake.intake.done.title": name,
  "intake.intake.done.when": slot,
  "intake.intake.progress": [[3, 11]],
  "intake.intake.review.change": [["Como você tem dormido?"]],
  "intake.intake.send": name,
  "notices.inviteMessage": [[{ patientFirstName: "Lívia", professionalName: "Marina Lopes", link: LINK }]],
  "notices.nearChangeMail": mails,
  "notices.automaticReplies.coming": slot,
  "notices.automaticReplies.change": [[LINK]],
  "notices.automaticReplies.other": [["(11) 90000-0099"], [null]],
  "notices.notices.automatic.moreSent": amounts,
  "notices.notices.automatic.sentAt": [[{ day, start: 568 }, day]],
  "notices.notices.automatic.waiting": amounts,
  "notices.notices.due": amounts,
  "notices.notices.later": amounts,
  "notices.notices.openFor": [[patient]],
  "notices.notices.sendOn": [
    [day, day],
    [day, "2027-02-21"],
    [day, "2027-02-01"],
  ],
  "notices.notices.visit": slot,
  "patients.measures.chart": [["Peso"]],
  "patients.measures.methodChanged": [["Bioimpedância"]],
  "patients.measures.point": [["71,4 kg", day]],
  "patients.measures.removeQuestion": [["74,1 kg", day]],
  "patients.invite.callOf": [[patient]],
  "patients.invite.calledOn": [
    [day, day],
    ["2026-12-20", day],
  ],
  "patients.patient.changes.line": report,
  "patients.patient.history.answers": [[2, day]],
  "patients.patient.join.joinedWith": [["Lívia"]],
  "patients.patient.join.question": [["Lívia"]],
  "patients.patient.samePhone": [["Lívia"]],
  "patients.patient.whole.keptUntil": [[day]],
  "patients.patient.whole.question": [[patient]],
  "patients.patients.amount": amounts,
  "patients.patients.lastVisit": [[day]],
  "patients.patients.withoutReturn": amounts,
  "patients.patients.next": slot,
  "patients.patients.notFound": [["Helena"]],
  "pdf.pdf.change": report,
  "pdf.pdf.guardian": [[patient]],
  "pdf.pdf.page": [[1, 2]],
  "pdf.pdf.record.takenOn": [[day]],
  "pdf.pdf.sent": [[day]],
  "pdf.pdf.unanswered": labels,
  "pdf.pdf.version": [[2]],
  "settings.security.password.errors.locked": until,
  "settings.security.forgotten.some": [[1], [8]],
  "settings.security.forgotten.errors.locked": until,
  "settings.security.totp.errors.begin.locked": until,
  "settings.security.totp.errors.confirm.locked": until,
  "settings.security.totp.errors.disable.locked": until,
  "settings.security.sessions.since": slot,
  "settings.settings.affected": amounts,
  "settings.settings.visits.horizonDays": amounts,
  "settings.settings.visits.minutes": [[0], [15]],
  "sign-in.signIn.errors.locked": until,
  "sign-in.signIn.first.errors.locked": until,
  "sign-in.signIn.recover.errors.locked": until,
  "system.system.lettersLeft": [[20], [1], [-1], [-3]],
  "system.tryAgainAt": until,
  "today.ageText": [[0], [1], [38]],
  "today.today.date": [[day]],
  "today.today.day.blocked": [["Congresso"], [""]],
  "today.today.day.free": [[{ start: 840, end: 900 }]],
  "today.today.day.over": [[SLOT], [null]],
  "today.today.news.line": ["booked", "rescheduled", "cancelled", "intake_corrected"].map((change) => [change, SLOT]),
  "today.today.next.alertsFrom": [[day]],
  "today.today.next.moreAlerts": amounts,
  "today.today.next.startsIn": [[40], [0], [-5]],
  "visit.visit.cancel.question": [[patient, SLOT]],
  "visit.visit.followUp.after": [[15]],
  "visit.visit.followUp.done": slot,
  "visit.visit.followUp.submit": slot,
  "visit.visit.agreement.left": [[40], [1], [-1], [-12]],
  "visit.visit.note.savedAt": [[545]],
  "visit.visit.previous.heading": [[day]],
  "visit.visit.report.guardian": [[patient]],
  "visit.visit.report.older": [[1, SLOT]],
  "visit.visit.report.sentAt": slot,
  "visit.visit.report.unanswered": labels,
  "visit.visit.when": slot,
};
for (const kind of ["booked", "reminder", "rescheduled", "cancelled", "link", "missed", "agreed"])
  samples[`notices.patientMessages.${kind}`] = visits;

export interface Phrase {
  /** Arquivo e caminho: "booking.booking.time.title". */
  path: string;
  text: string;
}

const missing = new Set<string>();
const unused = new Set(Object.keys(samples));

function collect(path: string, value: unknown): Phrase[] {
  if (typeof value === "string") return [{ path, text: value }];
  if (typeof value === "function") {
    unused.delete(path);
    if (!samples[path]) missing.add(path);
    return (samples[path] ?? []).flatMap((input) => collect(path, value(...input)));
  }
  if (Array.isArray(value)) return value.flatMap((item) => collect(path, item));
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, item]) => collect(`${path}.${key}`, item));
  return [{ path, text: String(value) }];
}

/** Todas as palavras de `src/content`, já com dado dentro. Arquivo novo entra sozinho. */
export async function readPhrases() {
  const files = readdirSync(FOLDER)
    .map((file) => file.replace(/\.ts$/, ""))
    .filter((file) => !HELPERS.includes(file));
  const phrases: Phrase[] = [];
  for (const file of files) phrases.push(...collect(file, { ...(await import(join(FOLDER, `${file}.ts`))) }));
  return { files, phrases, missing: [...missing], unused: [...unused] };
}
