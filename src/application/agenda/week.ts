import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import type { AppointmentRecord, Dependencies, Settings } from "@/application/ports";
import { parseRequest } from "@/application/shared/request";
import { day, kind } from "@/application/shared/schemas";
import { type Agenda, scheduleOn } from "@/domain/scheduling/agenda";
import { staffDays } from "@/domain/scheduling/availability";
import { addDays, mondayOf } from "@/domain/scheduling/time";
import type { Day } from "@/domain/scheduling/types";
import { loadAgenda } from "./load-agenda";
import { toStaffAppointment } from "@/application/shared/staff-appointment";

type Deps = Pick<Dependencies, "unitOfWork" | "clock" | "ids">;

export function toDayAgenda(agenda: Agenda<AppointmentRecord> & Settings, on: Day) {
  const { items, ...rest } = scheduleOn(agenda, on);
  return { ...rest, items: items.map(toStaffAppointment(agenda.practice)) };
}

export const week =
  (deps: Deps): StaffGateway["week"] =>
  async (input) => {
    const monday = mondayOf(parseRequest(day, input));
    const days = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
    return deps.unitOfWork.run(async (repositories) => {
      const agenda = await loadAgenda(repositories, deps, { from: monday, to: days.at(-1)! });
      const { kinds, bufferMinutes } = agenda.rules;
      return {
        monday,
        days: days.map((on) => toDayAgenda(agenda, on)),
        durations: { first: kinds.first.durationMinutes, return: kinds.return.durationMinutes },
        bufferMinutes,
      };
    });
  };

const searchSchema = z.object({ kind, from: day, days: z.int().min(1).max(92) });

export const freeSlots =
  (deps: Deps): StaffGateway["freeSlots"] =>
  async (input) => {
    const search = parseRequest(searchSchema, input);
    return deps.unitOfWork.run(async (repositories) => {
      const to = addDays(search.from, search.days - 1);
      const agenda = await loadAgenda(repositories, deps, { from: search.from, to });
      const duration = agenda.rules.kinds[search.kind].durationMinutes;
      return staffDays(agenda, { now: deps.clock.now(), duration, from: search.from, days: search.days });
    });
  };
