import type { NextVisit, StaffAppointment } from "@/application/contracts";
import { readIntake } from "@/application/shared/read-intake";
import type { AppointmentRecord, Dependencies, Repositories } from "@/application/ports";
import { type Reader, trailEntry } from "@/application/access/trail";
import { startsAt } from "@/domain/scheduling/appointment";
import { findPrevious } from "./previous-visit";

const MAX_ALERTS = 3;

/** O que ler antes de a pessoa entrar. */
export async function summarize(
  repositories: Repositories,
  deps: Pick<Dependencies, "clock" | "ids">,
  reader: Reader,
  next: AppointmentRecord,
  appointment: StaffAppointment,
): Promise<NextVisit> {
  const now = deps.clock.now();
  // Começou: o paciente está do lado, olhando para a mesma tela. O que é de saúde fica dentro da consulta.
  if (startsAt(next) <= now) {
    return { appointment, age: null, goal: null, alerts: [], alertCount: 0, alertsFrom: null, lastNote: null };
  }
  const { own, last } = await readIntake(repositories, next, now);
  const report = own[0] ?? last?.report ?? null;
  const lastNote = (await findPrevious(repositories, next))?.note ?? null;
  if (report || lastNote) await recordOnce(repositories, deps, reader, next.id, own[0]?.version ?? null);

  const alerts = report?.alerts ?? [];
  return {
    appointment,
    age: report?.age ?? null,
    goal:
      report?.sections.find(({ id }) => id === "goal")?.rows.find(({ fieldId }) => fieldId === "goals")?.value ?? null,
    alerts: alerts.slice(0, MAX_ALERTS),
    alertCount: alerts.length,
    alertsFrom: last?.day ?? null,
    lastNote,
  };
}

/**
 * Hoje é aberta dezenas de vezes por dia: uma linha por consulta e por sessão diz o mesmo sem esconder o resto. A que
 * não tem versão é só da anotação, e não vale por quem leu as respostas depois.
 */
async function recordOnce(
  { audit }: Repositories,
  deps: Pick<Dependencies, "clock" | "ids">,
  reader: Reader,
  appointmentId: string,
  intakeVersion: number | null,
) {
  const entries = await audit.ofAppointment(appointmentId);
  const isKnown = entries.some(
    (entry) =>
      entry.action === "summary_read" &&
      entry.sessionId === reader.sessionId &&
      (entry.intakeVersion !== null || intakeVersion === null),
  );
  if (isKnown) return;
  const subject = { type: "appointment", id: appointmentId } as const;
  await audit.append(trailEntry(deps, reader, { action: "summary_read", subject, intakeVersion }));
}
