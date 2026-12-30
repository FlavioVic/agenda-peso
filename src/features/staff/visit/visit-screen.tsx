"use client";

import type { ScreenProps } from "@/application/contracts";
import { endsAt, startsAt } from "@/domain/scheduling/appointment";
import { slotAt } from "@/domain/scheduling/time";
import { paths, useNavigation, useNow } from "@/features/shell";
import { Desk, Sheet } from "@/features/staff/shell";
import { canAgree } from "@/domain/patient/agreement";
import { Actions } from "./actions";
import { Agreement } from "./agreement";
import { Measures } from "./measures";
import { Notes, useNote } from "./notes";
import { Details, FirstLook, InTheirWords } from "./reading";
import { progressOf } from "./timing";
import { useAgreement } from "./use-agreement";
import { VisitHead } from "./visit-head";
import styles from "./visit.module.css";

/**
 * A consulta aberta é a mesa de trabalho: na pedra, quem é, do que cuidar e o que a pessoa pediu; em cima da agenda, a
 * folha onde se escreve e se decide; embaixo, o dia dela de manhã a noite e o que se consulta. No celular a folha vem
 * logo depois da atenção.
 */
export function VisitScreen({ initial }: ScreenProps<"VisitScreen">) {
  const { appointment, report, lastIntake, matchesFile } = initial;
  const now = useNow();
  const navigation = useNavigation();
  const note = useNote(appointment.id, initial.note);
  const agreement = useAgreement(appointment.id, initial.agreement);
  /** No retorno sem respostas novas, o PDF é o da última anamnese. */
  const answeredIn = report ? appointment.id : (lastIntake?.appointmentId ?? null);
  const hasStarted = startsAt(appointment) <= now;

  return (
    <div className={styles.screen}>
      <Desk minutes={appointment.start} />
      <div className={styles.table}>
        <VisitHead
          appointment={appointment}
          now={slotAt(now)}
          report={report ?? lastIntake?.report ?? null}
          pdfHref={answeredIn && navigation.href(paths.intakePdf(answeredIn))}
          matchesFile={matchesFile}
        />
        <FirstLook view={initial} />
        <Sheet minutes={appointment.start} progress={progressOf(appointment, slotAt(now))} className={styles.sheet}>
          <Notes {...note} />
          {canAgree(appointment, now) && (
            <>
              <Agreement {...agreement} appointment={appointment} onSent={navigation.refresh} />
              <Measures patientId={appointment.patient.id} day={appointment.day} />
            </>
          )}
          <Actions
            appointment={appointment}
            hasStarted={hasStarted}
            isOver={endsAt(appointment) <= now}
            hasNote={note.state.text.trim() !== "" || agreement.saved !== ""}
            onChange={navigation.refresh}
          />
        </Sheet>
        <InTheirWords view={initial} />
      </div>
      <Details view={initial} />
    </div>
  );
}
