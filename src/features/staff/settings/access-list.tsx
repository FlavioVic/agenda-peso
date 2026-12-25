"use client";

import { useEffect, useState } from "react";
import type { AccessEntry } from "@/application/contracts";
import { consent } from "@/content/consent";
import { capitalize, clock, longDay } from "@/content/format";
import { security } from "@/content/settings";
import { system } from "@/content/system";
import { useGateway } from "@/features/shell";
import { Button } from "@/features/ui";
import { byDay } from "./access-days";
import styles from "./settings.module.css";

const words = security.access;
const FEW = 6;

/** Quem abriu o quê, quando e de que aparelho. Chega depois da tela: quase nunca é o que se veio fazer aqui. */
export function AccessList() {
  const gateway = useGateway("staff");
  const [entries, setEntries] = useState<AccessEntry[] | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isWhole, setWhole] = useState(false);

  useEffect(() => {
    let isCurrent = true;
    gateway.recentAccess().then(
      (loaded) => isCurrent && setEntries(loaded),
      () => isCurrent && setEntries("failed"),
    );
    return () => {
      isCurrent = false;
    };
  }, [gateway, attempt]);

  return (
    <div className={styles.topic} aria-busy={entries === null || undefined}>
      <h3 className={styles.name}>{words.heading}</h3>
      {entries === "failed" ? (
        <>
          <p role="alert" className={styles.problem}>
            {system.unexpected}
          </p>
          <Button look="quiet" onClick={() => setAttempt((before) => before + 1)}>
            {system.retry}
          </Button>
        </>
      ) : entries === null ? (
        <p className={styles.soft}>{system.loading}</p>
      ) : (
        <>
          {entries.length === 0 && <p className={styles.soft}>{words.empty}</p>}
          {byDay(isWhole ? entries : entries.slice(0, FEW)).map(({ day, entries: ofDay }) => (
            <div key={day}>
              <p className={styles.soft}>{capitalize(longDay(day))}</p>
              <ul>
                {ofDay.map((entry) => (
                  <Entry key={entry.id} {...entry} />
                ))}
              </ul>
            </div>
          ))}
          {entries.length > FEW && (
            <Button look="quiet" aria-expanded={isWhole} onClick={() => setWhole(!isWhole)}>
              {isWhole ? consent.readLess : consent.readAll}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function Entry({ actor, action, outcome, patient, device, start }: AccessEntry & { start: number }) {
  const what = `${words.actors[actor]} ${words.actions[action]}`;
  const where = [patient?.name, device].filter(Boolean).join(", ");
  return (
    <li className={styles.entry}>
      <span className={styles.time}>{clock(start)}</span>
      <div>
        <p className={outcome === "denied" ? styles.problem : undefined}>
          {outcome === "denied" ? `${what}, ${words.denied}` : what}
        </p>
        {where && <p className={styles.soft}>{where}</p>}
      </div>
    </li>
  );
}
