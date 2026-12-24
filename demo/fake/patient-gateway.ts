import type { BookingOptions, IntakeState, PatientAppointment, PatientGateway } from "@/application/contracts";
import { ok } from "@/domain/result";

const responsible = {
  professionalName: "Marina Lopes",
  professionalCrn: "CRN-3 00000",
  privacyContact: "privacidade@exemplo.com.br",
  city: "São Paulo",
};

const days = [
  { day: "2027-03-15", starts: [480, 540, 630, 840, 930, 1020] },
  { day: "2027-03-16", starts: [540, 600, 900] },
  { day: "2027-03-18", starts: [480, 510, 540, 570, 600, 840, 870, 1050] },
];

const bookingOptions: BookingOptions = {
  kinds: [
    { kind: "first", durationMinutes: 60, modes: ["in_person", "online"], days },
    { kind: "return", durationMinutes: 30, modes: ["in_person", "online"], days },
  ],
  changeNoticeMinutes: 1440,
  responsible,
  practicePhone: "11900000000",
};

const appointment: PatientAppointment = {
  kind: "first",
  mode: "in_person",
  day: "2027-03-15",
  start: 630,
  end: 690,
  status: "confirmed",
  patientFirstName: "Helena",
  professionalName: responsible.professionalName,
  place: "Rua das Acácias, 120, sala 4",
  meetingUrl: null,
  practicePhone: "11900000000",
  canChange: true,
  changeUntil: "2027-03-14T13:30:00.000Z",
  cancelledByPractice: false,
  intake: "not_started",
};

const intake: IntakeState = {
  consent: { version: "2026-12-24", acceptedAt: null },
  responsible,
  answers: {},
  screenId: null,
  revision: 0,
  status: "not_started",
  editableUntil: "2027-03-15T13:30:00.000Z",
};

const savedAt = "2027-03-12T12:00:00.000Z";

/** Resposta fixa para cada método. `replies` troca as que um laboratório quiser mostrar diferentes. */
export function createFakePatientGateway(replies: Partial<PatientGateway> = {}): PatientGateway {
  return {
    bookingOptions: async () => bookingOptions,
    book: async () => ok(appointment),
    appointment: async () => appointment,
    rescheduleOptions: async () => days,
    reschedule: async ({ day, start }) => ok({ ...appointment, day, start, end: start + 60 }),
    cancel: async () => ok(null),
    privateLink: async () => new URL("#/c/exemplo", window.location.href).href,
    replaceLink: async () => ok(new URL("#/c/outro", window.location.href).href),
    calendarHref: async () => "data:text/calendar,BEGIN:VCALENDAR%0D%0AEND:VCALENDAR%0D%0A",
    unlockAnswers: async () => ok(null),
    lockAnswers: async () => {},
    intake: async () => ok(intake),
    acceptConsent: async () => ok({ acceptedAt: savedAt }),
    saveDraft: async ({ revision }) => ok({ revision: revision + 1, savedAt }),
    submitIntake: async () => ok({ version: 1 }),
    ...replies,
  };
}
