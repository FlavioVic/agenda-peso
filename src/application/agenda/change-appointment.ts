import { z } from "zod";
import { issueLink, revokeLinks } from "@/application/access/links";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findVisit, findVisitToChange } from "@/application/shared/find";
import { InvalidRequest, parseRequest } from "@/application/shared/request";
import { slot } from "@/application/shared/schemas";
import { type Reader, trailEntry } from "@/application/access/trail";
import { fail, ok } from "@/domain/result";
import { canStaffReschedule, checkStatusChange, startsAt } from "@/domain/scheduling/appointment";
import { compareSlots, DAY_MINUTES } from "@/domain/scheduling/time";
import { APPOINTMENT_STATUSES } from "@/domain/scheduling/types";
import { changeStatus, moveVisit } from "./change-visit";

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens">;

export const reschedule =
  (deps: Deps): StaffGateway["reschedule"] =>
  async (id, input) => {
    const to = parseRequest(slot, input);
    return deps.unitOfWork.changeAgenda(async (repositories) => {
      const appointment = await findVisitToChange(repositories, id);
      if (!appointment || !canStaffReschedule(appointment)) return fail("not_found");
      if (appointment.status === "confirmed" && compareSlots(appointment, to) === 0) return ok(null);
      if (startsAt(to) <= deps.clock.now()) return fail("too_late");
      const duration = appointment.end - appointment.start;
      if (to.start + duration > DAY_MINUTES) return fail("past_midnight");
      const moved = await moveVisit(repositories, deps, appointment, to, "professional");
      return moved.ok ? ok(null) : moved;
    });
  };

export const setStatus =
  (deps: Deps): StaffGateway["setStatus"] =>
  async (id, input) => {
    const status = parseRequest(z.enum(APPOINTMENT_STATUSES), input);
    return deps.unitOfWork.changeAgenda(async (repositories) => {
      const appointment = await findVisit(repositories, id);
      if (!appointment) return fail("not_found");
      const allowed = checkStatusChange(appointment, status, deps.clock.now());
      if (allowed.ok && appointment.status !== status) {
        await changeStatus(repositories, deps, appointment, status, "professional");
      }
      return allowed;
    });
  };

/** "Mandou para a pessoa errada?" Todos os links caem, e com eles a trava dos 15 erros. */
export const renewPrivateLink =
  (deps: Deps & Pick<Dependencies, "links">, reader: Reader): StaffGateway["renewPrivateLink"] =>
  async (id) => {
    const token = await deps.unitOfWork.run(async (repositories) => {
      const appointment = await findVisitToChange(repositories, id);
      if (!appointment) throw new InvalidRequest("Consulta que não existe.");
      await revokeLinks(repositories, deps, id);
      const subject = { type: "appointment", id } as const;
      await repositories.audit.append(trailEntry(deps, reader, { action: "link_renewed", subject }));
      return (await issueLink(repositories, deps, appointment, "professional")).token;
    });
    return deps.links.privateLink(token);
  };
