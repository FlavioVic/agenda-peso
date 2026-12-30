"use client";

import { useEffect, useRef, useState } from "react";
import { messageActions, messageErrors, notices as words } from "@/content/notices";
import { system } from "@/content/system";
import { ASKED_KINDS } from "@/domain/notices/types";
import { useGateway } from "@/features/shell";
import { Button } from "@/features/ui";
import type { SendMessageProps } from "./send-message";
import styles from "./send-message.module.css";
import { useAction } from "./use-action";

/**
 * O mesmo lugar da ação, quando ninguém precisa mandar nada. O que nasce de um fato da agenda já vai: só se conta. O que
 * só vai porque alguém pediu continua sendo um botão.
 */
export function AutomaticMessage({
  appointmentId,
  kind,
  label,
  spoken,
  look = "quiet",
  wide,
  before,
  onSent,
}: SendMessageProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [isDone, setDone] = useState(false);
  const answer = useRef<HTMLParagraphElement>(null);
  const asked = ASKED_KINDS.find((each) => each === kind);

  useEffect(() => {
    if (isDone) answer.current?.focus({ preventScroll: true });
  }, [isDone]);

  const send = async () => {
    const result = await run(async () => {
      if ((await before?.()) === false) return undefined;
      return asked ? gateway.sendNow(appointmentId, asked) : { ok: true as const };
    });
    if (!result) return;
    if (!result.ok) return setProblem(messageErrors[result.error]);
    setDone(true);
    onSent?.();
  };

  if (isDone || (!asked && !before)) {
    return (
      <p ref={answer} tabIndex={-1} role="status" className={styles.sent}>
        {words.automatic.goes[kind]}
      </p>
    );
  }
  return (
    <div className={styles.block}>
      <Button
        look={look}
        wide={wide}
        aria-label={isWorking ? undefined : spoken}
        waiting={isWorking ? system.working : null}
        reserve={[system.working]}
        onClick={() => void send()}
      >
        {label ?? messageActions[kind]}
      </Button>
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </div>
  );
}
