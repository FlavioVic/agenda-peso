import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findVisitToChange } from "@/application/shared/find";
import { InvalidRequest, parseRequest } from "@/application/shared/request";
import { revision } from "@/application/shared/schemas";
import { ok } from "@/domain/result";

const input = z.object({ text: z.string().max(20_000), revision });

/** Dois aparelhos nunca se sobrescrevem: quem está atrás recebe `conflict` e a tela mostra os dois textos. */
export const saveNote =
  ({ unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">): StaffGateway["saveNote"] =>
  async (appointmentId, typed) => {
    const { text, revision } = parseRequest(input, typed);
    return unitOfWork.run(async (repositories) => {
      if (!(await findVisitToChange(repositories, appointmentId))) throw new InvalidRequest("Consulta que não existe.");
      const stored = await repositories.notes.find(appointmentId);
      // Já está escrito assim: a gravação anterior chegou e a resposta dela se perdeu.
      if ((stored?.text ?? "") === text) return ok({ revision: stored?.revision ?? 0 });
      const note = { appointmentId, text, revision: revision + 1, savedAt: clock.now() };
      const saved = await repositories.notes.save(note);
      return saved.ok ? ok({ revision: note.revision }) : saved;
    });
  };
