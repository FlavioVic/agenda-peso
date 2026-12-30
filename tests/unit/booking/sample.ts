import type { BookingOptions, PatientAppointment } from "@/application/contracts";

/** Sexta, 1º de janeiro, não tem vaga. O consultório não abre em fim de semana. */
const first = [
  { day: "2026-12-30", starts: [480, 660, 1050] },
  { day: "2026-12-31", starts: [540, 660] },
  { day: "2027-01-04", starts: [660] },
  { day: "2027-01-08", starts: [720, 1140] },
];

export const options: BookingOptions = {
  kinds: [
    { kind: "first", durationMinutes: 60, modes: ["in_person", "online"], days: first },
    { kind: "return", durationMinutes: 30, modes: ["online"], days: [{ day: "2026-12-31", starts: [660, 690] }] },
  ],
  changeNoticeMinutes: 1440,
  responsible: {
    professionalName: "Marina Lopes",
    professionalCrn: "CRN-3 00000",
    privacyContact: "privacidade@exemplo.com.br",
    city: "São Paulo",
  },
  practicePhone: "11900000000",
};

export const appointment: PatientAppointment = {
  kind: "first",
  mode: "in_person",
  day: "2026-12-30",
  start: 660,
  end: 720,
  status: "confirmed",
  patientFirstName: "Ana",
  professionalName: "Marina Lopes",
  place: "Rua das Acácias, 120, sala 4",
  meetingUrl: null,
  practicePhone: "11900000000",
  canChange: true,
  changeUntil: "2026-12-29T14:00:00.000Z",
  cancelledByPractice: false,
  agreement: null,
  intake: "not_started",
};
