import { type Reader, trailEntry } from "@/application/access/trail";
import type { ArchivedFile, Dependencies, IntakeVersion, RecordDocumentInput, Repositories } from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { limitRequests } from "@/application/shared/request";
import { buildReport } from "@/domain/intake/report";
import { agreementItems } from "@/domain/patient/agreement";
import { slotAt } from "@/domain/scheduling/time";
import type { Day, Slot } from "@/domain/scheduling/types";

export interface PatientCopy {
  /** O dia em que foi tirada. */
  day: Day;
  bytes: Uint8Array;
}

/** Como cada arquivo se chama. Vem de fora porque o nome do PDF é o mesmo em todo lugar. */
export interface CopyNames {
  record: string;
  data: string;
  unsent: string;
  intake(slot: Slot): string;
}

type Tools = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "limiter" | "document" | "archive">;

/**
 * Tudo o que o sistema guarda de uma pessoa, para entregar a ela: a ficha e as anamneses em PDF, para ler, e os dados
 * em JSON, para levar a outro lugar. A trilha é gravada na mesma transação da leitura: sem ela, nada sai.
 */
export const patientCopy =
  (deps: Tools, reader: Reader, names: CopyNames) =>
  async (patientId: string): Promise<PatientCopy | null> => {
    await limitRequests(deps.limiter, ["pdf", reader.sessionId ?? reader.requestId]);
    const now = deps.clock.now();
    const today = slotAt(now).day;
    const record = await deps.unitOfWork.run(async (repositories) => {
      const patient = await findPatient(repositories, patientId);
      const subject = { type: "patient", id: patient?.id ?? null } as const;
      const outcome = patient ? "ok" : "denied";
      await repositories.audit.append(trailEntry(deps, reader, { action: "patient_exported", subject, outcome }));
      return patient && { patient, ...(await readWholeRecord(repositories, patient.id)) };
    });
    if (!record) return null;

    const { patient, visits, measurements } = record;
    const files: ArchivedFile[] = [
      { name: names.record, content: await deps.document.renderRecord(toSheet(record, today)) },
    ];
    for (const { visit, intakes } of visits) {
      const [latest, first] = [intakes[0], intakes.at(-1)];
      if (!latest || !first) continue;
      const { day, start, kind, mode } = visit;
      // Consulta antiga sai como era: a idade é a daquele dia.
      const report = buildReport(latest, first.answers, { mode, today: day < today ? day : today });
      const content = await deps.document.render({ day, start, kind, mode, patientName: patient.name, report });
      files.push({ name: names.intake(visit), content });
    }

    const { calledAt, draftsNotSent, joined, footprint } = record;
    const appointments = visits.map(({ visit, ...written }) => ({ ...visit, ...written }));
    const data = { exportedAt: now, patient, calledAt, joined, appointments, measurements, ...footprint };
    files.push({ name: names.data, content: json(data) });
    // O nutricionista nunca vê o que não foi enviado. Fica à parte, para ser entregue sem ser aberto.
    if (draftsNotSent.length > 0) files.push({ name: names.unsent, content: json(draftsNotSent) });
    return { day: today, bytes: deps.archive.pack(files) };
  };

const json = (value: unknown) => new TextEncoder().encode(`${JSON.stringify(value, null, 2)}\n`);

async function readWholeRecord(repositories: Repositories, patientId: string) {
  const { appointments, intakes, drafts, notes, agreements, measurements, patients } = repositories;
  const sent = await intakes.ofPatient(patientId);
  const draftsNotSent = [];
  const visits = [];
  for (const { patient: _, ...visit } of await appointments.ofPatient(patientId)) {
    const versions = sent.filter(({ appointmentId }) => appointmentId === visit.id);
    const draft = await drafts.find(visit.id);
    if (draft) draftsNotSent.push(draft);
    visits.push({
      visit,
      intakes: versions,
      // O que a IA escreveu sobre a pessoa também é dela.
      summaries: await readSummaries(intakes, versions),
      note: await notes.find(visit.id),
      agreement: await agreements.find(visit.id),
    });
  }
  return {
    visits,
    draftsNotSent,
    measurements: await measurements.ofPatient(patientId),
    calledAt: await patients.lastCall(patientId),
    joined: await patients.joinedTo(patientId),
    footprint: await patients.footprint(patientId),
  };
}

async function readSummaries(intakes: Repositories["intakes"], versions: IntakeVersion[]) {
  const found = [];
  for (const { appointmentId, version } of versions) found.push(await intakes.summaryOf(appointmentId, version));
  return found.filter((summary) => summary !== null);
}

type WholeRecord = Awaited<ReturnType<typeof readWholeRecord>> & { patient: { name: string; phone: string } };

const toSheet = ({ patient, visits, measurements }: WholeRecord, today: Day): RecordDocumentInput => ({
  patientName: patient.name,
  phone: patient.phone,
  day: today,
  visits: visits.map(({ visit: { day, start, kind, mode, status }, intakes, note, agreement }) => ({
    day,
    start,
    kind,
    mode,
    status,
    hasAnswers: intakes.length > 0,
    note: note?.text || null,
    agreement: agreementItems(agreement?.text ?? ""),
  })),
  measurements: measurements.map(({ measureId, day, value, method }) => ({ measureId, day, value, method })),
});
