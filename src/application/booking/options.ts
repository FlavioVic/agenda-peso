import { loadOpenAgenda } from "@/application/agenda/load-agenda";
import type { BookingOptions, PatientGateway } from "@/application/contracts";
import type { Dependencies, PatientSession } from "@/application/ports";
import { limitRequests } from "@/application/shared/request";
import { responsibleOf } from "@/application/shared/responsible";
import { canPatientReschedule } from "@/domain/scheduling/appointment";
import { patientDays } from "@/domain/scheduling/availability";
import { VISIT_KINDS } from "@/domain/scheduling/types";
import { findLinkedVisit } from "./linked-visit";

export const bookingOptions =
  (
    deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "limiter">,
    { origin }: PatientSession,
  ): PatientGateway["bookingOptions"] =>
  async () => {
    await limitRequests(deps.limiter, ["bookingOptions", origin.address]);
    return deps.unitOfWork.run(async (repositories): Promise<BookingOptions> => {
      const agenda = await loadOpenAgenda(repositories, deps);
      const { rules, practice } = agenda;
      return {
        kinds: VISIT_KINDS.map((kind) => {
          const { durationMinutes, modes } = rules.kinds[kind];
          const days = patientDays(agenda, { now: deps.clock.now(), duration: durationMinutes });
          return { kind, durationMinutes, modes, days };
        }),
        changeNoticeMinutes: rules.changeNoticeMinutes,
        responsible: responsibleOf(practice),
        practicePhone: practice.phone,
      };
    });
  };

export const rescheduleOptions =
  (
    deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens">,
    session: PatientSession,
  ): PatientGateway["rescheduleOptions"] =>
  () =>
    deps.unitOfWork.run(async (repositories) => {
      const linked = await findLinkedVisit(repositories, deps, session);
      if (!linked) return [];
      const agenda = await loadOpenAgenda(repositories, deps);
      const now = deps.clock.now();
      const { id, start, end } = linked.appointment;
      if (!canPatientReschedule(agenda.rules, linked.appointment, now)) return [];
      return patientDays(agenda, { now, duration: end - start, ignoreId: id });
    });
