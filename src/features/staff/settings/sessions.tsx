"use client";

import { useState } from "react";
import type { SessionView } from "@/application/contracts";
import { security } from "@/content/settings";
import { system } from "@/content/system";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Done } from "@/features/staff/visit/done";
import { Button } from "@/features/ui";
import styles from "./settings.module.css";

const words = security.sessions;

interface SessionsProps {
  sessions: SessionView[];
  onEnd: (id: string) => void;
  onEndOthers: () => void;
}

export function Sessions({ sessions, onEnd, onEndOthers }: SessionsProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem } = useAction();
  const [isDone, setDone] = useState(false);
  const ordered = [...sessions].sort((a, b) => Number(b.current) - Number(a.current));

  return (
    <div className={styles.topic}>
      <h3 className={styles.name}>{words.heading}</h3>
      <ul>
        {ordered.map(({ id, device, startedAt, current, isAssistant }) => (
          <li key={id} className={styles.session}>
            <div>
              <p>{device}</p>
              {isAssistant && <p className={styles.soft}>{words.assistant}</p>}
              <p className={styles.soft}>{current ? words.current : words.since(slotAt(startedAt))}</p>
            </div>
            {!current && (
              <Button
                look="text"
                aria-label={`${words.end} ${device}`}
                onClick={() =>
                  void run(async () => {
                    await gateway.endSession(id);
                    onEnd(id);
                  })
                }
              >
                {words.end}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {sessions.length > 1 && (
        <Button
          look="quiet"
          waiting={isWorking ? system.working : null}
          onClick={() =>
            void run(async () => {
              await gateway.endOtherSessions();
              setDone(true);
              onEndOthers();
            })
          }
        >
          {words.endOthers}
        </Button>
      )}
      {isDone && sessions.length === 1 && <Done>{words.ended}</Done>}
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </div>
  );
}
