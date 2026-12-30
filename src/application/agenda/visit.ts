import { answersLocked } from "@/application/access/unlock";
import type { NoteView, StaffGateway } from "@/application/contracts";
import { type IntakeReading, readIntake } from "@/application/shared/read-intake";
import type { AppointmentRecord, Dependencies, Note, Repositories } from "@/application/ports";
import { findVisit } from "@/application/shared/find";
import { id as idSchema } from "@/application/shared/schemas";
import { type Reader, trailEntry } from "@/application/access/trail";
import { findPrevious } from "./previous-visit";
import { toStaffAppointment } from "@/application/shared/staff-appointment";

type Tools = Pick<Dependencies, "clock" | "ids">;

export const visit =
  (deps: Tools & Pick<Dependencies, "unitOfWork" | "limiter">, reader: Reader): StaffGateway["visit"] =>
  async (id) => {
    const found = await deps.unitOfWork.run(async (repositories) => {
      const appointment = await findVisit(repositories, id);
      const intake = appointment && (await readIntake(repositories, appointment, deps.clock.now()));
      await recordReading(repositories, deps, reader, id, intake);
      if (!appointment || !intake) return null;
      const active = await repositories.tokens.active(id, deps.clock.now());
      return { active, view: await toView(repositories, appointment, intake) };
    });
    // Fora da transação: a conta dos erros mora em outra conexão.
    return found && { ...found.view, answersLocked: await answersLocked(deps, found.active) };
  };

async function recordReading(
  { audit }: Repositories,
  deps: Tools,
  reader: Reader,
  id: string,
  intake: IntakeReading | null,
) {
  if (!intake) {
    // Quem tenta id por id aparece em "Últimos acessos".
    const subject = { type: "appointment", id: idSchema.safeParse(id).data ?? null } as const;
    return audit.append(trailEntry(deps, reader, { action: "intake_read", subject, outcome: "denied" }));
  }
  const read = intake.own[0] ?? intake.last?.report;
  const entry = trailEntry(deps, reader, {
    // Sem anamnese nenhuma, ainda há anotação e medida na tela.
    action: read ? "intake_read" : "patient_read",
    // No retorno, a leitura é da consulta de onde as respostas vieram.
    subject: { type: "appointment", id: intake.last?.appointmentId ?? id },
    intakeVersion: read?.version ?? null,
  });
  return audit.append(entry);
}

/** Quem já veio não marca "primeira": ou se enganou, ou é outra pessoa com o mesmo nome e o mesmo número. */
async function matchesFile(
  { appointments }: Repositories,
  { id, patient, kind, status, createdAt }: AppointmentRecord,
) {
  if (kind !== "first" || status !== "confirmed") return false;
  const others = await appointments.ofPatient(patient.id);
  return others.some((other) => other.id !== id && other.status !== "cancelled" && other.createdAt < createdAt);
}

const toNoteView = (note: Note | null): NoteView => ({
  text: note?.text ?? "",
  revision: note?.revision ?? 0,
  savedAt: note?.savedAt ?? null,
});

async function toView(repositories: Repositories, appointment: AppointmentRecord, { own, last }: IntakeReading) {
  const [report = null, ...olderReports] = own;
  const { practice } = await repositories.settings.read();
  return {
    appointment: toStaffAppointment(practice)(appointment),
    report,
    olderReports,
    summary: report && ((await repositories.intakes.summaryOf(appointment.id, report.version))?.summary ?? null),
    note: toNoteView(await repositories.notes.find(appointment.id)),
    agreement: toNoteView(await repositories.agreements.find(appointment.id)),
    previous: await findPrevious(repositories, appointment),
    lastIntake: last,
    matchesFile: await matchesFile(repositories, appointment),
  };
}
