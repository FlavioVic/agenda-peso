import { and, asc, eq } from "drizzle-orm";
import type { AppointmentRecord, Dependencies, IntakeVersion } from "@/application/ports";
import { buildReport } from "@/domain/intake/report";
import { slotAt } from "@/domain/scheduling/time";
import { intakeFileName } from "@/infrastructure/pdf";
import type { Database } from "./client";
import { accessTokens, appointmentChanges, appointments, auditLog, consents, outbox } from "./schema";

export interface ExportedFile {
  name: string;
  content: string | Uint8Array;
}

type Tools = Pick<Dependencies, "unitOfWork" | "clock" | "ids"> & {
  document: Dependencies["document"];
};

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

/**
 * Tudo o que o sistema guarda de uma pessoa, para entregar a ela: um arquivo de dados e um PDF por anamnese enviada.
 * A linha na trilha vai na mesma transação da leitura: sem ela, nada sai. Nulo quando o cadastro não existe.
 */
export async function exportPatient(db: Database, tools: Tools, patientId: string): Promise<ExportedFile[] | null> {
  const now = tools.clock.now();
  const record = await tools.unitOfWork.run(async (repositories) => {
    const patient = await repositories.patients.find(patientId);
    if (!patient) return null;
    await repositories.audit.append({
      id: tools.ids.next(),
      at: now,
      actor: "system",
      action: "patient_exported",
      subject: { type: "patient", id: patientId },
      intakeVersion: null,
      outcome: "ok",
      sessionId: null,
      requestId: "export-patient",
    });
    const visits = [];
    for (const { patient: _, ...visit } of await repositories.appointments.ofPatient(patientId)) {
      const intakes = await repositories.intakes.ofAppointment(visit.id);
      const summaries = [];
      for (const { version } of intakes) summaries.push(await repositories.intakes.summaryOf(visit.id, version));
      visits.push({
        visit,
        intakes,
        // O que a IA escreveu sobre a pessoa também é dela.
        summaries: summaries.filter((summary) => summary !== null),
        draft: await repositories.drafts.find(visit.id),
        note: await repositories.notes.find(visit.id),
        agreement: await repositories.agreements.find(visit.id),
      });
    }
    return { patient, visits, measurements: await repositories.measurements.ofPatient(patientId) };
  });
  if (!record) return null;

  const { patient, visits, measurements } = record;
  const metadata = await readMetadata(db, patientId);
  const data = {
    exportedAt: now,
    patient,
    appointments: visits.map(({ visit, draft: _, ...written }) => ({ ...visit, ...written })),
    measurements,
    ...metadata,
  };
  const files: ExportedFile[] = [{ name: "dados.json", content: json(data) }];

  // O nutricionista nunca vê o que não foi enviado. Fica à parte, para ser entregue sem ser aberto.
  const drafts = visits.flatMap(({ draft }) => draft ?? []);
  if (drafts.length > 0) files.push({ name: "rascunhos-nao-enviados.json", content: json(drafts) });

  for (const { visit, intakes } of visits) {
    const file = await renderIntake(tools.document, { ...visit, patient }, intakes, now);
    if (file) files.push(file);
  }
  return files;
}

/** O que não é cifrado e as portas não listam por paciente. De link e sessão, só as datas: o hash não diz nada a ninguém. */
async function readMetadata(db: Database, patientId: string) {
  const isTheirs = eq(appointments.patientId, patientId);
  const { appointmentId, type, by, at, day, startMinute } = appointmentChanges;
  const { version, textHash, mode, acceptedAt } = consents;
  const { use, createdBy, createdAt, expiresAt, revokedAt } = accessTokens;
  const { kind, dueAt, status, statusAt } = outbox;
  const { action, actor, intakeVersion, outcome } = auditLog;
  return {
    changes: await db
      .select({ appointmentId, type, by, at, day, start: startMinute })
      .from(appointmentChanges)
      .innerJoin(appointments, eq(appointments.id, appointmentId))
      .where(isTheirs)
      .orderBy(asc(appointmentChanges.insertionOrder)),
    consents: await db
      .select({ appointmentId: consents.appointmentId, version, textHash, mode, acceptedAt })
      .from(consents)
      .innerJoin(appointments, eq(appointments.id, consents.appointmentId))
      .where(isTheirs)
      .orderBy(asc(acceptedAt)),
    links: await db
      .select({ appointmentId: accessTokens.appointmentId, use, createdBy, createdAt, expiresAt, revokedAt })
      .from(accessTokens)
      .innerJoin(appointments, eq(appointments.id, accessTokens.appointmentId))
      .where(isTheirs)
      .orderBy(asc(accessTokens.insertionOrder)),
    notices: await db
      .select({ appointmentId: outbox.appointmentId, kind, dueAt, status, statusAt })
      .from(outbox)
      .innerJoin(appointments, eq(appointments.id, outbox.appointmentId))
      .where(isTheirs)
      .orderBy(asc(outbox.insertionOrder)),
    accesses: [
      ...(await db
        .select({ at: auditLog.at, action, actor, subjectId: auditLog.subjectId, intakeVersion, outcome })
        .from(auditLog)
        .innerJoin(appointments, eq(appointments.id, auditLog.subjectId))
        .where(isTheirs)
        .orderBy(asc(auditLog.insertionOrder))),
      ...(await db
        .select({ at: auditLog.at, action, actor, subjectId: auditLog.subjectId, intakeVersion, outcome })
        .from(auditLog)
        .where(and(eq(auditLog.subjectType, "patient"), eq(auditLog.subjectId, patientId)))
        .orderBy(asc(auditLog.insertionOrder))),
    ],
  };
}

/** `versions` vem da mais nova para a mais velha. O PDF mostra a última e o que mudou desde a primeira. */
async function renderIntake(
  document: Tools["document"],
  { day, start, kind, mode, patient }: Omit<AppointmentRecord, "patient"> & { patient: { name: string } },
  versions: IntakeVersion[],
  now: string,
): Promise<ExportedFile | null> {
  const [latest, first] = [versions[0], versions.at(-1)];
  if (!latest || !first) return null;
  // Consulta antiga sai como era: a idade é a daquele dia.
  const today = slotAt(now).day;
  const report = buildReport(latest, first.answers, { mode, today: day < today ? day : today });
  return {
    name: intakeFileName({ day, start }),
    content: await document.render({ day, start, kind, mode, patientName: patient.name, report }),
  };
}
