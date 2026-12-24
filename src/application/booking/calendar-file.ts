import type { Dependencies, PatientSession } from "@/application/ports";
import { findLinkedVisit } from "./linked-visit";

/** O `.ics` da consulta deste aparelho, ou nulo sem link. Fora do contrato: quem chama é a rota do arquivo. */
export const calendarFile =
  (deps: Pick<Dependencies, "unitOfWork" | "clock" | "tokens" | "calendar">, session: PatientSession) =>
  (): Promise<string | null> =>
    deps.unitOfWork.run(async (repositories) => {
      const linked = await findLinkedVisit(repositories, deps, session);
      if (!linked) return null;
      const { id, sequence, day, start, end, mode, status } = linked.appointment;
      const { practice } = await repositories.settings.read();
      return deps.calendar.render({
        id,
        sequence,
        // Arquivo sem METHOD: a data é a de quando ele foi feito, e quem decide o mais novo é `sequence`.
        updatedAt: deps.clock.now(),
        day,
        start,
        end,
        mode,
        place: mode === "in_person" ? practice.address : null,
        cancelled: status === "cancelled",
      });
    });
