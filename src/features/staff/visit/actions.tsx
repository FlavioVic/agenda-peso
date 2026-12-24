"use client";

import { useState } from "react";
import type { StaffAppointment } from "@/application/contracts";
import { Cancel } from "./cancel";
import { FollowUp } from "./follow-up";
import { LinkTools } from "./link-tools";
import { Outcome } from "./outcome";
import { Reschedule } from "./reschedule";
import styles from "./visit.module.css";

interface ActionsProps {
  appointment: StaffAppointment;
  hasStarted: boolean;
  isOver: boolean;
  hasNote: boolean;
  onChange: () => void;
}

/** O que dá para fazer agora, com a ação do momento em latão: "Veio", depois "Marcar retorno", ou "Remarcar". */
export function Actions({ appointment, hasStarted, isOver, hasNote, onChange }: ActionsProps) {
  const [open, setOpen] = useState<"followUp" | "reschedule" | null>(null);
  const { id, status } = appointment;
  const wasLost = status === "no_show" || status === "cancelled";
  return (
    <div className={styles.actions}>
      <Outcome
        appointment={appointment}
        hasStarted={hasStarted}
        isAside={open !== null}
        hasNote={hasNote}
        onStatus={onChange}
      />
      <div className={styles.pair}>
        {hasStarted && !wasLost && (
          <FollowUp
            appointment={appointment}
            isMain={status === "completed"}
            isOpen={open === "followUp"}
            onToggle={(isOpen) => setOpen(isOpen ? "followUp" : null)}
            onDone={onChange}
          />
        )}
        {status !== "completed" && (
          <Reschedule
            appointment={appointment}
            isMain={wasLost}
            isOpen={open === "reschedule"}
            onToggle={(isOpen) => setOpen(isOpen ? "reschedule" : null)}
            onDone={onChange}
          />
        )}
      </div>
      {status === "confirmed" && !isOver && (
        <div className={styles.minor}>
          <LinkTools appointmentId={id} onDone={onChange} />
          <Cancel appointment={appointment} onDone={onChange} />
        </div>
      )}
    </div>
  );
}
