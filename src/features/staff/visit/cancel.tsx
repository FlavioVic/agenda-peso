"use client";

import type { StaffAppointment } from "@/application/contracts";
import { system } from "@/content/system";
import { visit as words } from "@/content/visit";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Confirm } from "@/features/ui";

export function Cancel({ appointment, onDone }: { appointment: StaffAppointment; onDone: () => void }) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const cancel = () =>
    run(async () => {
      const result = await gateway.setStatus(appointment.id, "cancelled");
      if (!result.ok) return setProblem(words.outcome.errors[result.error]);
      onDone();
    });
  return (
    <Confirm
      look="text"
      open={words.cancel.open}
      question={words.cancel.question(appointment.patient.name, appointment)}
      confirm={words.cancel.confirm}
      keep={words.cancel.keep}
      waiting={isWorking ? system.working : null}
      problem={problem}
      onConfirm={() => void cancel()}
    />
  );
}
