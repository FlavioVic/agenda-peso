import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findVisitToChange } from "@/application/shared/find";
import { makesSense } from "@/domain/notices/queue";
import { ASKED_KINDS } from "@/domain/notices/types";
import { fail, ok } from "@/domain/result";

/** Põe na fila do envio automático a mensagem que alguém pediu. Pedir de novo enquanto ela espera não cria outra. */
export const sendNow =
  ({ unitOfWork, clock, ids }: Pick<Dependencies, "unitOfWork" | "clock" | "ids">): StaffGateway["sendNow"] =>
  (appointmentId, kind) =>
    unitOfWork.changeAgenda(async (repositories) => {
      const now = clock.now();
      const appointment = await findVisitToChange(repositories, appointmentId);
      if (!appointment) return fail("not_found");
      if (!ASKED_KINDS.includes(kind) || !makesSense(kind, appointment, now)) return fail("stale");
      const { notices } = repositories;
      const waiting = await notices.findOpen(appointmentId, kind);
      // Alguém tinha aberto no WhatsApp e desistiu: agora vai sozinha.
      if (waiting) await notices.setStatus(waiting.id, "pending", now);
      else {
        const id = ids.next();
        await notices.enqueue([{ id, key: `asked:${id}`, kind, appointmentId, dueAt: now }]);
      }
      return ok(undefined);
    });
