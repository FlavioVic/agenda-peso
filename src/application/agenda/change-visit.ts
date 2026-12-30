import { adjustLinks } from "@/application/access/links";
import { announce } from "@/application/notices";
import type { AppointmentRecord, Dependencies, NewAppointment, Repositories } from "@/application/ports";
import type { Actor } from "@/domain/audit";
import type { AgendaFact } from "@/domain/notices/types";
import { ok, type Result } from "@/domain/result";
import type { AppointmentStatus, Slot } from "@/domain/scheduling/types";

/*
 * As três mudanças da agenda, iguais para o paciente e para o painel. Quem pode mudar e quando se decide antes;
 * aqui a consulta, os avisos e os links mudam juntos, na transação de quem chamou.
 */

type Tools = Pick<Dependencies, "clock" | "ids" | "tokens">;
type Changed = Promise<Result<AppointmentRecord, "slot_taken">>;

async function readChanged({ appointments }: Repositories, id: string) {
  const appointment = await appointments.find(id);
  if (!appointment) throw new Error("A consulta sumiu no meio da mudança.");
  return appointment;
}

export async function addVisit(
  repositories: Repositories,
  tools: Tools,
  visit: Omit<NewAppointment, "id">,
  by: Actor,
): Changed {
  const id = tools.ids.next();
  const added = await repositories.appointments.add({ ...visit, id }, { by, at: tools.clock.now() });
  if (!added.ok) return added;
  const appointment = await readChanged(repositories, id);
  await announce(repositories, tools, { type: "booked", by, appointment });
  return ok(appointment);
}

/** A duração combinada vale mesmo que os ajustes tenham mudado depois. */
export async function moveVisit(
  repositories: Repositories,
  tools: Tools,
  { id, day, start, end }: AppointmentRecord,
  to: Slot,
  by: Actor,
): Changed {
  const slot = { day: to.day, start: to.start, end: to.start + end - start };
  const moved = await repositories.appointments.move(id, slot, { by, at: tools.clock.now() });
  if (!moved.ok) return moved;
  const appointment = await readChanged(repositories, id);
  await adjustLinks(repositories, tools, appointment);
  await announce(repositories, tools, { type: "rescheduled", by, appointment, before: { day, start } });
  return ok(appointment);
}

const FACT_OF: Record<AppointmentStatus, AgendaFact> = {
  confirmed: "reopened",
  cancelled: "cancelled",
  completed: "completed",
  no_show: "no_show",
};

export async function changeStatus(
  repositories: Repositories,
  tools: Tools,
  { id }: AppointmentRecord,
  status: AppointmentStatus,
  by: Actor,
): Promise<AppointmentRecord> {
  await repositories.appointments.setStatus(id, status, { by, at: tools.clock.now() });
  const appointment = await readChanged(repositories, id);
  await announce(repositories, tools, { type: FACT_OF[status], by, appointment });
  return appointment;
}
