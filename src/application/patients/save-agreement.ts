import { z } from "zod";
import { adjustLinks } from "@/application/access/links";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findVisitToChange } from "@/application/shared/find";
import { InvalidRequest, parseRequest } from "@/application/shared/request";
import { revision } from "@/application/shared/schemas";
import { AGREEMENT_LIMIT, canAgree } from "@/domain/patient/agreement";
import { fail, ok } from "@/domain/result";

const input = z.object({ text: z.string().trim().max(AGREEMENT_LIMIT), revision });

/** O paciente lê o que se grava aqui, e o link dele passa a durar até perto do retorno. */
export const saveAgreement =
  ({ unitOfWork, ...tools }: Pick<Dependencies, "unitOfWork" | "clock" | "tokens">): StaffGateway["saveAgreement"] =>
  async (appointmentId, typed) => {
    const { text, revision } = parseRequest(input, typed);
    return unitOfWork.run(async (repositories) => {
      const visit = await findVisitToChange(repositories, appointmentId);
      if (!visit) throw new InvalidRequest("Consulta que não existe.");
      const now = tools.clock.now();
      if (!canAgree(visit, now)) return fail("stale");
      const stored = await repositories.agreements.find(appointmentId);
      // Já está escrito assim: a gravação anterior chegou e a resposta dela se perdeu.
      if ((stored?.text ?? "") === text) return ok({ revision: stored?.revision ?? 0 });
      const agreement = { appointmentId, text, revision: revision + 1, savedAt: now };
      const saved = await repositories.agreements.save(agreement);
      if (!saved.ok) return saved;
      await adjustLinks(repositories, tools, visit);
      return ok({ revision: agreement.revision });
    });
  };
