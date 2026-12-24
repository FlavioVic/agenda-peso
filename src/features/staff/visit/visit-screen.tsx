"use client";

import { useRef } from "react";
import type { ScreenProps } from "@/application/contracts";
import { visit as words } from "@/content/visit";
import { endsAt, startsAt } from "@/domain/scheduling/appointment";
import { paths, useNavigation, useNow } from "@/features/shell";
import { Button } from "@/features/ui";
import { Actions } from "./actions";
import { Measures } from "./measures";
import { Notes, useNote } from "./notes";
import { Reading } from "./reading";
import { VisitHead } from "./visit-head";
import styles from "./visit.module.css";

/** A consulta aberta: à esquerda o que se lê, à direita o que se escreve e se decide. */
export function VisitScreen({ initial }: ScreenProps<"VisitScreen">) {
  const { appointment, report, lastIntake } = initial;
  const now = useNow();
  const navigation = useNavigation();
  const note = useNote(appointment.id, initial.note);
  const panel = useRef<HTMLDivElement>(null);
  const hasStarted = startsAt(appointment) <= now;

  const goToNotes = () => {
    panel.current?.querySelector("textarea")?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: "start" });
  };

  return (
    <div className={styles.screen}>
      <VisitHead
        appointment={appointment}
        report={report ?? lastIntake?.report ?? null}
        pdfHref={report && navigation.href(paths.intakePdf(appointment.id))}
      >
        <span className={styles.jump}>
          <Button look="text" onClick={goToNotes}>
            {words.note.label}
          </Button>
        </span>
      </VisitHead>
      <div className={styles.columns}>
        <Reading view={initial} />
        <div ref={panel} className={styles.panel}>
          <Notes {...note} />
          {hasStarted && appointment.status !== "no_show" && appointment.status !== "cancelled" && (
            <Measures patientId={appointment.patient.id} day={appointment.day} />
          )}
          <Actions
            appointment={appointment}
            hasStarted={hasStarted}
            isOver={endsAt(appointment) <= now}
            hasNote={note.state.text.trim() !== ""}
            onChange={navigation.refresh}
          />
        </div>
      </div>
    </div>
  );
}
