import { z } from "zod";
import type { StaffGateway } from "@/application/contracts";
import type { Dependencies } from "@/application/ports";
import { parseRequest } from "@/application/shared/request";
import { searchText } from "@/domain/patient/name";
import { slotAt } from "@/domain/scheduling/time";
import { calledOn } from "./invite-back";

export const patients =
  ({ unitOfWork, clock }: Pick<Dependencies, "unitOfWork" | "clock">): StaffGateway["patients"] =>
  async (query) => {
    const text = searchText(parseRequest(z.string().max(200), query));
    const found = await unitOfWork.run(({ patients }) => patients.search(text, slotAt(clock.now())));
    return found.map(({ calledAt, ...person }) => ({ ...person, calledOn: calledOn(calledAt, person.lastVisit) }));
  };
