import { revokeLinks } from "@/application/access/links";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { findPatient } from "@/application/shared/find";
import { parseRequest } from "@/application/shared/request";
import { person as personSchema } from "@/application/shared/schemas";
import { type Reader, trailEntry } from "@/application/access/trail";
import { patientKey } from "@/domain/patient/name";
import { fail } from "@/domain/result";
import { checkPerson } from "./check-person";

export const updatePatient =
  (
    deps: Pick<Dependencies, "unitOfWork" | "clock" | "ids" | "tokens">,
    reader: Reader,
  ): StaffGateway["updatePatient"] =>
  async (id, input) => {
    const checked = checkPerson(parseRequest(personSchema, input));
    if (!checked.ok) return checked;
    const { name, phone } = checked.value;
    return deps.unitOfWork.run(async (repositories) => {
      const known = await findPatient(repositories, id);
      if (!known) return fail("not_found");
      const updated = await repositories.patients.update({ id, name, phone, key: patientKey(name, phone) });
      if (!updated.ok) return updated;
      if (known.phone !== phone) {
        // Quem recebeu mensagem no número errado ficou com o link, e saberia os 4 números de quem é.
        const visits = await repositories.appointments.ofPatient(id);
        for (const visit of visits) await revokeLinks(repositories, deps, visit.id);
      }
      const subject = { type: "patient", id } as const;
      await repositories.audit.append(trailEntry(deps, reader, { action: "patient_updated", subject }));
      return updated;
    });
  };
