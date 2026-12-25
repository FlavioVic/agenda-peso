"use client";

import { useState } from "react";
import type { AppointmentStatus, StaffAppointment } from "@/application/contracts";
import { system } from "@/content/system";
import { statusNames } from "@/content/today";
import { visit as words } from "@/content/visit";
import { useGateway } from "@/features/shell";
import { SendMessage, useAction } from "@/features/staff/shell";
import { Button, Confirm } from "@/features/ui";
import styles from "./actions.module.css";
import { Done } from "./done";

interface OutcomeProps {
  appointment: StaffAppointment;
  hasStarted: boolean;
  /** Há outra escolha aberta embaixo, com o botão dela: só uma chapa de latão por vez. */
  isAside: boolean;
  /** Quem escreveu na consulta provavelmente atendeu: "Faltou" pergunta uma vez. */
  hasNote: boolean;
  onStatus: (status: AppointmentStatus) => void;
}

/** Como foi. Ninguém marca sozinho: "não veio, avisou às 10h" também é anotação. */
export function Outcome({ appointment, hasStarted, isAside, hasNote, onStatus }: OutcomeProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [hasActed, setActed] = useState(false);
  const { id, status } = appointment;

  const mark = (next: AppointmentStatus) =>
    void run(async () => {
      const result = await gateway.setStatus(id, next);
      if (!result.ok) return setProblem(words.outcome.errors[result.error]);
      setActed(true);
      onStatus(next);
    });

  if (status === "confirmed" && !hasStarted) return null;
  return (
    <div>
      {status === "confirmed" ? (
        <div className={styles.outcome}>
          <Button
            look={isAside ? "quiet" : "main"}
            wide
            waiting={isWorking ? system.working : null}
            onClick={() => mark("completed")}
          >
            {words.outcome.came}
          </Button>
          {hasNote ? (
            <Confirm
              open={words.outcome.missed}
              question={words.outcome.missedWithNote}
              confirm={words.outcome.confirmMissed}
              keep={words.outcome.keep}
              waiting={isWorking ? system.working : null}
              onConfirm={() => mark("no_show")}
            />
          ) : (
            <Button look="quiet" disabled={isWorking} onClick={() => mark("no_show")}>
              {words.outcome.missed}
            </Button>
          )}
        </div>
      ) : (
        <Done key={status} isFresh={hasActed}>
          <span className={styles.settled}>
            <b>{statusNames[status]}</b>
            {status !== "cancelled" && (
              <Button look="text" disabled={isWorking} onClick={() => mark("confirmed")}>
                {words.outcome.undo}
              </Button>
            )}
          </span>
        </Done>
      )}
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
      {status === "no_show" && <SendMessage appointmentId={id} kind="missed" onSent={() => onStatus(status)} />}
      {status === "cancelled" && <SendMessage appointmentId={id} kind="cancelled" onSent={() => onStatus(status)} />}
    </div>
  );
}
