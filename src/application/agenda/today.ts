import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { parseRequest } from "@/application/shared/request";
import { day } from "@/application/shared/schemas";
import type { Reader } from "@/application/access/trail";
import { slotAt } from "@/domain/scheduling/time";
import { loadAgenda } from "./load-agenda";
import { readNews } from "./news";
import { summarize } from "./next-visit";
import { toStaffAppointment } from "@/application/shared/staff-appointment";
import { toDayAgenda } from "./week";

/** `input` troca só o dia da lista. A próxima consulta, as novidades e as pendências são sempre as de agora. */
export const today =
  (deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids">, reader: Reader): StaffGateway["today"] =>
  async (input) => {
    const moment = slotAt(deps.clock.now());
    const shown = input === undefined ? moment.day : parseRequest(day, input);
    return deps.unitOfWork.run(async (repositories) => {
      const agenda = await loadAgenda(repositories, deps, { from: shown, to: shown });
      const toStaff = toStaffAppointment(agenda.practice);
      const next = await repositories.appointments.firstEndingAfter(moment);
      return {
        ...toDayAgenda(agenda, shown),
        isClosed: agenda.rules.weekHours.every((periods) => periods.length === 0),
        next: next && (await summarize(repositories, deps, reader, next, toStaff(next))),
        unresolved: (await repositories.appointments.unresolved(moment)).map(toStaff),
        news: await readNews(repositories, deps, toStaff),
      };
    });
  };
