import { type Reader, trailEntry } from "@/application/access/trail";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { fail, ok } from "@/domain/result";
import { readKeeping } from "./keeping";

/** Quem pediu para ser esquecido. O pedido recusado também fica na trilha. */
export const erasePatient =
  (deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids">, reader: Reader): StaffGateway["erasePatient"] =>
  async (id) => {
    // A resposta sai como texto, e não como recusa: a recusa desfaria a linha da trilha.
    const outcome = await deps.unitOfWork.changeAgenda(async (repositories) => {
      const person = await findPatient(repositories, id);
      if (!person) return "not_found";
      const { status } = await readKeeping(repositories, id, deps.clock.now());
      const outcome = status === "free" ? await repositories.patients.erase(id) : status;
      const subject = { type: "patient", id } as const;
      const isDone = outcome === "erased";
      await repositories.audit.append(
        trailEntry(deps, reader, { action: "patient_erased", subject, outcome: isDone ? "ok" : "denied" }),
      );
      return outcome;
    });
    return outcome === "erased" ? ok(null) : fail(outcome);
  };
