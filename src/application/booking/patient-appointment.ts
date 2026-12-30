import type { PatientAppointment } from "@/application/contracts";
import type { AppointmentRecord, Settings } from "@/application/ports";
import { firstName } from "@/domain/patient/name";
import { canPatientReschedule, changeDeadline, isCancelledByPractice, startsAt } from "@/domain/scheduling/appointment";
import type { Instant } from "@/domain/scheduling/types";

/** Da hora de começar em diante, as respostas são do consultório. Remarcada, a consulta as abre de novo. */
export const isIntakeOpen = (appointment: AppointmentRecord, now: Instant) =>
  appointment.status === "confirmed" && now < startsAt(appointment);

/** O que o paciente vê da própria consulta. Sem id: com ele, alguém tentaria o de outra pessoa. */
export function toPatientAppointment(
  appointment: AppointmentRecord,
  { rules, practice }: Settings,
  now: Instant,
  agreement: PatientAppointment["agreement"] = null,
): PatientAppointment {
  const { kind, mode, day, start, end, status, patient } = appointment;
  return {
    kind,
    mode,
    day,
    start,
    end,
    // Falta e atendida chegam iguais até o aparelho: ninguém precisa ler que faltou.
    status: status === "no_show" ? "completed" : status,
    patientFirstName: firstName(patient.name),
    professionalName: practice.professionalName,
    place: mode === "in_person" ? practice.address : null,
    meetingUrl: mode === "online" ? practice.meetingUrl : null,
    practicePhone: practice.phone,
    canChange: canPatientReschedule(rules, appointment, now),
    changeUntil: changeDeadline(rules, appointment),
    cancelledByPractice: isCancelledByPractice(appointment),
    intake: isIntakeOpen(appointment, now) ? appointment.intake : "closed",
    agreement,
  };
}
