"use client";

import { useEffect, useRef } from "react";
import type { StaffAppointment } from "@/application/contracts";
import { datedSlot } from "@/content/format";
import { settings as words } from "@/content/settings";
import { system } from "@/content/system";
import { Button } from "@/features/ui";
import styles from "./save-bar.module.css";
import type { SettingsState } from "./use-settings";

/** Presa no pé enquanto há o que salvar: os ajustes são compridos, e o botão não pode ficar longe de quem mudou. */
export function SaveBar({ state }: { state: SettingsState }) {
  const { isDirty, isSaved, isWorking, problem, affected } = state;
  const waiting = isWorking ? system.working : null;
  const isAsking = affected.length > 0;
  const status = problem ?? (isAsking ? words.affected(affected.length) : isSaved ? words.saved : words.unsaved);
  return (
    <div className={styles.bar} data-shown={isDirty || isSaved || undefined} inert={!isDirty && !isSaved}>
      <div className={styles.words}>
        <p role="status" className={problem ? styles.problem : undefined}>
          {(isDirty || isSaved) && status}
        </p>
        {isAsking && <AffectedList appointments={affected} />}
      </div>
      {isDirty && (
        <div className={styles.answers}>
          {isAsking && (
            <Button look="text" disabled={isWorking} onClick={state.keepLooking}>
              {words.keep}
            </Button>
          )}
          <Button waiting={waiting} onClick={() => void (isAsking ? state.saveAnyway() : state.submit())}>
            {isAsking ? words.saveAnyway : words.submit}
          </Button>
        </div>
      )}
    </div>
  );
}

function AffectedList({ appointments }: { appointments: StaffAppointment[] }) {
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => list.current?.focus({ preventScroll: true }), []);
  return (
    // Lista que rola precisa receber o foco, senão o teclado não a percorre.
    <ul ref={list} tabIndex={0} className={styles.affected}>
      {appointments.map((visit) => (
        <li key={visit.id}>
          <span>{visit.patient.name}</span>
          <span className={styles.when}>{datedSlot(visit)}</span>
        </li>
      ))}
    </ul>
  );
}
