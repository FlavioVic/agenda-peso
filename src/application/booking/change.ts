import { changeStatus, moveVisit } from "@/application/agenda/change-visit";
import { loadAgenda } from "@/application/agenda/load-agenda";
import type { PatientGateway } from "@/application/contracts";
import type { Dependencies, PatientSession } from "@/application/ports";
import { slot } from "@/application/shared/schemas";
import { fail, ok } from "@/domain/result";
import { canPatientCancel, canPatientReschedule, startsAt } from "@/domain/scheduling/appointment";
import { isOpenToPatient } from "@/domain/scheduling/availability";
import { compareSlots } from "@/domain/scheduling/time";
import { findLinkedVisit, type LinkedVisit, limitLink } from "./linked-visit";
import { toPatientAppointment } from "./patient-appointment";

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens" | "limiter">;

export const appointment =
  (
    deps: Pick<Dependencies, "unitOfWork" | "clock" | "tokens">,
    session: PatientSession,
  ): PatientGateway["appointment"] =>
  () =>
    deps.unitOfWork.run(async (repositories) => {
      const linked = await findLinkedVisit(repositories, deps, session);
      if (!linked) return null;
      return toPatientAppointment(linked.appointment, await repositories.settings.read(), deps.clock.now());
    });

export const reschedule =
  (deps: Deps, session: PatientSession): PatientGateway["reschedule"] =>
  async (input) => {
    const wanted = slot.safeParse(input);
    if (!wanted.success) return fail("slot_taken");
    await limitLink(deps, session, "reschedule");
    const { day, start } = wanted.data;

    const moved = await deps.unitOfWork.changeAgenda(async (repositories) => {
      const linked = await findLinkedVisit(repositories, deps, session);
      if (!linked) return fail("not_found");
      const { appointment } = linked;
      const agenda = await loadAgenda(repositories, deps, { from: day, to: day });
      const now = deps.clock.now();

      const isSameHour = compareSlots(appointment, wanted.data) === 0;
      if (isSameHour && appointment.status === "confirmed") {
        return ok({ ...linked, view: toPatientAppointment(appointment, agenda, now) });
      }
      if (!canPatientReschedule(agenda.rules, appointment, now)) return fail("too_late");
      const search = { now, duration: appointment.end - appointment.start, ignoreId: appointment.id };
      if (!isOpenToPatient(agenda, { day, start }, search)) return fail("slot_taken");
      const result = await moveVisit(repositories, deps, appointment, { day, start }, "patient");
      if (!result.ok) return result;
      const { link } = (await findLinkedVisit(repositories, deps, session)) ?? linked;
      return ok({ link, appointment: result.value, view: toPatientAppointment(result.value, agenda, now) });
    });
    if (!moved.ok) return moved;
    await keepLonger(session, moved.value);
    return ok(moved.value.view);
  };

/** O que este aparelho guarda vence junto com a consulta: sem isto, o link sumiria na hora antiga. */
async function keepLonger(session: PatientSession, { link, appointment }: LinkedVisit) {
  const kept = await session.read();
  if (kept.link) await session.keep("link", kept.link, link.expiresAt);
  if (kept.unlock) await session.keep("unlock", kept.unlock, startsAt(appointment));
}

export const cancel =
  (deps: Deps, session: PatientSession): PatientGateway["cancel"] =>
  async () => {
    await limitLink(deps, session, "cancel");
    return deps.unitOfWork.changeAgenda(async (repositories) => {
      const linked = await findLinkedVisit(repositories, deps, session);
      if (!linked) return fail("not_found");
      const { appointment } = linked;
      // A resposta se perdeu na rede e a pessoa tentou de novo: já está como ela pediu.
      if (appointment.status === "cancelled") return ok(null);
      const { rules } = await repositories.settings.read();
      if (!canPatientCancel(rules, appointment, deps.clock.now())) return fail("too_late");
      await changeStatus(repositories, deps, appointment, "cancelled", "patient");
      return ok(null);
    });
  };
