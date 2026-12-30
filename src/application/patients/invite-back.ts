import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { inviteMessage } from "@/content/notices";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { firstName } from "@/domain/patient/name";
import { fail, ok } from "@/domain/result";
import { slotAt } from "@/domain/scheduling/time";
import type { Day, Instant } from "@/domain/scheduling/types";

/**
 * Chama de volta quem veio e não marcou o retorno. Nada sai daqui: quem envia é a pessoa. O dia fica anotado, para
 * ninguém ser chamado duas vezes sem querer. O link é o de marcar, igual para todo mundo, e não abre dado de ninguém.
 */
export const inviteBack =
  ({ unitOfWork, clock, links }: Pick<Dependencies, "unitOfWork" | "clock" | "links">): StaffGateway["inviteBack"] =>
  (id) =>
    unitOfWork.run(async (repositories) => {
      const person = await findPatient(repositories, id);
      if (!person) return fail("not_found");
      const now = clock.now();
      const today = slotAt(now);
      const visits = await repositories.appointments.ofPatient(id);
      const isComing = visits.some(
        ({ status, day, end }) =>
          status === "confirmed" && (day > today.day || (day === today.day && end > today.start)),
      );
      if (isComing) return fail("stale");

      await repositories.patients.noteCall(id, now);
      const { practice } = await repositories.settings.read();
      const text = inviteMessage({
        patientFirstName: firstName(person.name),
        professionalName: practice.professionalName,
        link: links.bookReturn,
      });
      return ok({ whatsappUrl: whatsappUrl(person.phone, text), text });
    });

/** Quando chamou, se foi depois da última vez que a pessoa veio. Antes disso, o chamado já deu certo. */
export function calledOn(calledAt: Instant | null, lastVisit: Day | null): Day | null {
  const day = calledAt && slotAt(calledAt).day;
  return day && lastVisit && day >= lastVisit ? day : null;
}
