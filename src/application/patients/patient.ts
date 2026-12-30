import { toStaffAppointment } from "@/application/shared/staff-appointment";
import type { MeasureSeries, PatientView, StaffGateway } from "@/application/contracts";
import type {
  AppointmentRecord,
  Dependencies,
  IntakeVersion,
  Measurement,
  Note,
  PatientRecord,
  Repositories,
} from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { type Reader, trailEntry } from "@/application/access/trail";
import { compareAnswers } from "@/domain/intake/changes";
import { agreementItems } from "@/domain/patient/agreement";
import { MEASURES } from "@/domain/patient/measures";
import { endsAt } from "@/domain/scheduling/appointment";
import type { Instant } from "@/domain/scheduling/types";
import { calledOn } from "./invite-back";
import { readKeeping } from "./keeping";

export const patient =
  (deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids">, reader: Reader): StaffGateway["patient"] =>
  (id) =>
    deps.unitOfWork.run(async (repositories) => {
      const person = await findPatient(repositories, id);
      const entry = trailEntry(deps, reader, {
        action: "patient_read",
        subject: { type: "patient", id: person?.id ?? null },
        outcome: person ? "ok" : "denied",
      });
      await repositories.audit.append(entry);
      if (!person) return null;

      const visits = await repositories.appointments.ofPatient(id);
      const intakes = await repositories.intakes.ofPatient(id);
      const next = findNext(visits, deps.clock.now());
      const lastVisit = visits.find(({ status }) => status === "completed")?.day ?? null;
      const samePhone = await repositories.patients.samePhone(person.phone);
      const joined = await repositories.patients.joinedTo(id);
      return {
        ...person,
        ...(await toHistory(repositories, id, visits, intakes, next)),
        calledOn: calledOn(await repositories.patients.lastCall(id), lastVisit),
        changes: compareLastTwo(intakes),
        measures: toSeries(await repositories.measurements.ofPatient(id)),
        samePhone: samePhone.filter((other) => other.id !== id).map(toName),
        joined: joined.map(toName),
        keeping: await readKeeping(repositories, id, deps.clock.now()),
      };
    });

const toName = ({ id, name }: PatientRecord) => ({ id, name });

/** `visits` vem da mais nova para a mais velha: a próxima é a última que ainda não terminou. */
const findNext = (visits: AppointmentRecord[], now: Instant) =>
  visits.findLast((visit) => visit.status === "confirmed" && endsAt(visit) > now) ?? null;

const byVisit = (notes: Note[]) => new Map(notes.map(({ appointmentId, text }) => [appointmentId, text]));

async function toHistory(
  { settings, notes, agreements }: Repositories,
  patientId: string,
  visits: AppointmentRecord[],
  intakes: IntakeVersion[],
  next: AppointmentRecord | null,
): Promise<Pick<PatientView, "next" | "visits">> {
  const toStaff = toStaffAppointment((await settings.read()).practice);
  const [written, agreed] = [byVisit(await notes.ofPatient(patientId)), byVisit(await agreements.ofPatient(patientId))];
  return {
    next: next && toStaff(next),
    visits: visits
      .filter((visit) => visit !== next)
      .map((visit) => ({
        appointment: toStaff(visit),
        intakes: intakes
          .filter(({ appointmentId }) => appointmentId === visit.id)
          .map(({ version, submittedAt }) => ({ version, submittedAt })),
        note: written.get(visit.id) || null,
        agreement: agreementItems(agreed.get(visit.id) ?? ""),
      })),
  };
}

/** Uma anamnese por consulta, sempre na versão mais nova. Correção da mesma consulta não é evolução. */
function compareLastTwo(intakes: IntakeVersion[]) {
  const [after] = intakes;
  const before = intakes.find(({ appointmentId }) => appointmentId !== after?.appointmentId);
  return after && before ? compareAnswers(before.answers, after.answers) : [];
}

/** Todas as medidas, também as sem ponto: é desta lista que a tela oferece o que anotar. */
const toSeries = (measurements: Measurement[]): MeasureSeries[] =>
  MEASURES.map((measure) => ({
    ...measure,
    points: measurements
      .filter(({ measureId }) => measureId === measure.id)
      .map(({ id, day, value, method }) => ({ id, day, value, method })),
  }));
