import type { AppointmentRecord, IntakeVersion, Repositories } from "@/application/ports";
import { buildReport } from "@/domain/intake/report";
import type { IntakeReport } from "@/domain/intake/types";
import { endsAt } from "@/domain/scheduling/appointment";
import { slotAt } from "@/domain/scheduling/time";
import type { Day, Instant, Mode } from "@/domain/scheduling/types";

export interface IntakeReading {
  /** As versões desta consulta, da mais nova para a mais velha. */
  own: IntakeReport[];
  /** A última anamnese que a pessoa tinha mandado, só quando esta consulta não tem a dela. */
  last: { appointmentId: string; day: Day; report: IntakeReport } | null;
}

/**
 * O retorno costuma vir sem respostas novas, e a alergia de janeiro continua valendo em fevereiro. Isto é só do painel:
 * o paciente nunca vê nada de outra consulta. Quem chama registra a leitura.
 */
export async function readIntake(
  { appointments, intakes }: Pick<Repositories, "appointments" | "intakes">,
  visit: AppointmentRecord,
  now: Instant,
): Promise<IntakeReading> {
  // Consulta antiga fica como era: a idade e os avisos são os daquele dia.
  const today = slotAt(now).day;
  const readOn = visit.day < today ? visit.day : today;
  const own = toReports(await intakes.ofAppointment(visit.id), visit.mode, readOn);
  if (own.length > 0) return { own, last: null };

  const sent = (await intakes.ofPatient(visit.patient.id)).filter(({ submittedAt }) => submittedAt < endsAt(visit));
  const [latest] = sent;
  const source = latest && (await appointments.find(latest.appointmentId));
  if (!latest || !source) return { own, last: null };
  const versions = sent.filter(({ appointmentId }) => appointmentId === source.id);
  const [report] = toReports(versions, source.mode, readOn);
  return { own, last: report ? { appointmentId: source.id, day: slotAt(latest.submittedAt).day, report } : null };
}

function toReports(versions: IntakeVersion[], mode: Mode, today: Day): IntakeReport[] {
  const first = versions.at(-1);
  return first ? versions.map((version) => buildReport(version, first.answers, { mode, today })) : [];
}
