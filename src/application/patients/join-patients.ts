import { type Reader, trailEntry } from "@/application/access/trail";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { fail, ok } from "@/domain/result";

type Tools = Pick<Dependencies, "unitOfWork" | "clock" | "ids">;

/** Quem sabe que é a mesma pessoa é o nutricionista. As telas só oferecem quando o WhatsApp ou o nome já batem. */
export const joinPatients =
  (deps: Tools, reader: Reader): StaffGateway["joinPatients"] =>
  (id, otherId) =>
    deps.unitOfWork.changeAgenda(async (repositories) => {
      const [kept, other] = [await findPatient(repositories, id), await findPatient(repositories, otherId)];
      if (!kept || !other || kept.id === other.id) return fail("not_found");
      await repositories.patients.join(other.id, kept.id);
      const subject = { type: "patient", id: kept.id } as const;
      await repositories.audit.append(trailEntry(deps, reader, { action: "patient_joined", subject }));
      return ok(null);
    });

export const separatePatient =
  (deps: Tools, reader: Reader): StaffGateway["separatePatient"] =>
  (id, joinedId) =>
    deps.unitOfWork.changeAgenda(async (repositories) => {
      const person = await findPatient(repositories, id);
      const joined = person ? await repositories.patients.joinedTo(id) : [];
      if (!joined.some((other) => other.id === joinedId)) return fail("not_found");
      await repositories.patients.separate(joinedId);
      const subject = { type: "patient", id } as const;
      await repositories.audit.append(trailEntry(deps, reader, { action: "patient_separated", subject }));
      return ok(null);
    });
