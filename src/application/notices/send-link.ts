import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findVisitToChange } from "@/application/shared/find";
import { makesSense } from "@/domain/notices/queue";
import { fail, ok } from "@/domain/result";

/** Põe o link na fila do envio automático. Pedir de novo enquanto ele espera não cria outro. */
export const sendLink =
  ({ unitOfWork, clock, ids }: Pick<Dependencies, "unitOfWork" | "clock" | "ids">): StaffGateway["sendLink"] =>
  (appointmentId) =>
    unitOfWork.changeAgenda(async (repositories) => {
      const now = clock.now();
      const appointment = await findVisitToChange(repositories, appointmentId);
      if (!appointment) return fail("not_found");
      if (!makesSense("link", appointment, now)) return fail("stale");
      const { notices } = repositories;
      const waiting = await notices.findOpen(appointmentId, "link");
      // Alguém tinha aberto no WhatsApp e desistiu: agora vai sozinha.
      if (waiting) await notices.setStatus(waiting.id, "pending", now);
      else {
        const id = ids.next();
        await notices.enqueue([{ id, key: `asked:${id}`, kind: "link", appointmentId, dueAt: now }]);
      }
      return ok(undefined);
    });
