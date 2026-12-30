import type { PatientAppointment } from "@/application/contracts";

/** Quarta, 30 de dezembro, das 11h ao meio-dia em São Paulo: das 14h às 15h em UTC. */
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

export const online: PatientAppointment = {
  ...appointment,
  mode: "online",
  place: null,
  meetingUrl: "https://chamada.exemplo.com.br/sala",
};
