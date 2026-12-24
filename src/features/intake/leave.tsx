"use client";

import { useEffect, useId, useRef } from "react";
import { intake } from "@/content/intake";
import { Button } from "@/features/ui";
import styles from "./intake.module.css";

interface LeaveProps {
  /** As obrigatórias estão respondidas: dá para mandar assim mesmo. */
  canSend: boolean;
  waiting: string | null;
  isBusy: boolean;
  onLater: () => void;
  onSend: () => void;
  onStay: () => void;
}

/** A pergunta de quem quer parar, no lugar da linha de baixo. Esc desiste. */
export function Leave({ canSend, waiting, isBusy, onLater, onSend, onStay }: LeaveProps) {
  const { question, later, sendPart, keepGoing } = intake.leave;
  const id = useId();
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    group.current?.focus({ preventScroll: true });
    group.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <div
      ref={group}
      role="group"
      tabIndex={-1}
      aria-labelledby={id}
      className={styles.leave}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !isBusy) onStay();
      }}
    >
      <p id={id}>{question}</p>
      <Button wide waiting={waiting} disabled={isBusy} onClick={onLater}>
        {later}
      </Button>
      <div className={styles.others}>
        {canSend && (
          <Button look="quiet" disabled={isBusy} onClick={onSend}>
            {sendPart}
          </Button>
        )}
        <Button look="text" disabled={isBusy} onClick={onStay}>
          {keepGoing}
        </Button>
      </div>
    </div>
  );
}
