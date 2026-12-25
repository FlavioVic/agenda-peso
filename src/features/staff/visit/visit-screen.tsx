"use client";

import type { ScreenProps } from "@/application/contracts";
import { endsAt, startsAt } from "@/domain/scheduling/appointment";
import { paths, useNavigation, useNow } from "@/features/shell";
import { Actions } from "./actions";
import { Measures } from "./measures";
import { Notes, useNote } from "./notes";
import { FirstLook, Reading } from "./reading";
import { VisitHead } from "./visit-head";
import styles from "./visit.module.css";

/**
 * A consulta aberta: à esquerda o que se lê, à direita o que se escreve e se decide. No celular a anotação vem logo
 * depois da atenção, e o resto das respostas embaixo dela.
 */
export function VisitScreen({ initial }: ScreenProps<"VisitScreen">) {
  const { appointment, report, lastIntake, matchesFile } = initial;
  const now = useNow();
  const navigation = useNavigation();
  const note = useNote(appointment.id, initial.note);
  const hasStarted = startsAt(appointment) <= now;

  return (
    <div className={styles.screen}>
      <VisitHead
        appointment={appointment}
        report={report ?? lastIntake?.report ?? null}
        pdfHref={report && navigation.href(paths.intakePdf(appointment.id))}
        matchesFile={matchesFile}
      />
      <div className={styles.columns}>
        <FirstLook view={initial} />
        <div className={styles.panel}>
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
        <Reading view={initial} />
      </div>
    </div>
  );
}
