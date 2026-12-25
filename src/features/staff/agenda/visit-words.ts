import type { StaffAppointment } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { intakeStatusNames, statusNames, today } from "@/content/today";
import type { Block } from "@/domain/scheduling/types";

/** No retorno as respostas são opcionais, e quem já veio não tem o que mandar. */
export function situationOf({ status, kind, intake }: StaffAppointment) {
  if (status !== "confirmed") return statusNames[status];
  return kind === "return" && intake === "not_started" ? null : intakeStatusNames[intake];
}

export const nameOfBlock = ({ reason, source }: Pick<Block, "reason" | "source">) =>
  source === "holiday" ? agenda.block.holiday(reason) : today.day.blocked(reason);
