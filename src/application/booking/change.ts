import { changeStatus, moveVisit } from "@/application/agenda/change-visit";
import { loadAgenda } from "@/application/agenda/load-agenda";
import type { PatientAppointment, PatientGateway } from "@/application/contracts";
import type { Dependencies, PatientSession, Repositories } from "@/application/ports";
import { parseRequest } from "@/application/shared/request";
import { slot } from "@/application/shared/schemas";
import { agreementItems, canAgree } from "@/domain/patient/agreement";
import { fail, ok } from "@/domain/result";
import { canPatientCancel, canPatientReschedule, startsAt } from "@/domain/scheduling/appointment";
import { isOpenToPatient } from "@/domain/scheduling/availability";
import { compareSlots } from "@/domain/scheduling/time";
import { findLinkedVisit, isDeviceUnlocked, type LinkedVisit, limitLink } from "./linked-visit";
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
      const now = deps.clock.now();
      const agreement = await readAgreement(repositories, deps, session, linked);
      return toPatientAppointment(linked.appointment, await repositories.settings.read(), now, agreement);
    });

/** O link diz que há algo combinado. O quê, só no aparelho que digitou os 4 números. */
async function readAgreement(
  repositories: Repositories,
  deps: Pick<Dependencies, "clock" | "tokens">,
  session: PatientSession,
  { link, appointment }: LinkedVisit,
): Promise<PatientAppointment["agreement"]> {
  if (!canAgree(appointment, deps.clock.now())) return null;
  const items = agreementItems((await repositories.agreements.find(appointment.id))?.text ?? "");
  if (items.length === 0) return null;
  return { items: (await isDeviceUnlocked(repositories, deps, session, link)) ? items : null };
}

export const reschedule =
  (deps: Deps, session: PatientSession): PatientGateway["reschedule"] =>
  async (input) => {
    const { day, start } = parseRequest(slot, input);
    await limitLink(deps, session, "reschedule");

    const moved = await deps.unitOfWork.changeAgenda(async (repositories) => {
      const linked = await findLinkedVisit(repositories, deps, session);
      if (!linked) return fail("not_found");
      const { appointment } = linked;
      const agenda = await loadAgenda(repositories, deps, { from: day, to: day });
      const now = deps.clock.now();

      const isSameHour = compareSlots(appointment, { day, start }) === 0;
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
