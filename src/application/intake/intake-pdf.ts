import type { Dependencies } from "@/application/ports";
import { findVisit } from "@/application/shared/find";
import { limitRequests } from "@/application/shared/request";
import { type Reader, trailEntry } from "@/application/access/trail";
import type { Slot } from "@/domain/scheduling/types";
import { readIntake } from "@/application/shared/read-intake";

export interface IntakePdf extends Slot {
  bytes: Uint8Array;
}

/** Nulo quando a consulta não existe ou não tem anamnese. A trilha é gravada antes de o arquivo existir. */
export const intakePdf =
  (deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "limiter" | "document">, reader: Reader) =>
  async (appointmentId: string): Promise<IntakePdf | null> => {
    await limitRequests(deps.limiter, ["pdf", reader.sessionId ?? reader.requestId]);
    const input = await deps.unitOfWork.run(async (repositories) => {
      const appointment = await findVisit(repositories, appointmentId);
      const [report] = appointment ? (await readIntake(repositories, appointment, deps.clock.now())).own : [];
      const entry = trailEntry(deps, reader, {
        action: "intake_pdf",
        subject: { type: "appointment", id: appointment?.id ?? null },
        intakeVersion: report?.version ?? null,
        outcome: report ? "ok" : "denied",
      });
      await repositories.audit.append(entry);
      if (!appointment || !report) return null;
      const { patient, kind, mode, day, start } = appointment;
      return { patientName: patient.name, kind, mode, day, start, report };
    });
    if (!input) return null;
    return { day: input.day, start: input.start, bytes: await deps.document.render(input) };
  };
