"use client";

import { useEffect, useRef, useState } from "react";
import type { Minutes, StaffAppointment } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { appointment as appointmentWords } from "@/content/appointment";
import { booking } from "@/content/booking";
import { system } from "@/content/system";
import { today } from "@/content/today";
import { visit as visitWords } from "@/content/visit";
import { paths } from "@/features/shell";
import { SendMessage, useAutomaticMessages } from "@/features/staff/shell";
import { Done } from "@/features/staff/visit/done";
import { SlotPicker } from "@/features/staff/visit/slot-picker";
import { Button, ButtonLink } from "@/features/ui";
import { Panel } from "./panel";
import styles from "./panel.module.css";
import type { MoveForm } from "./use-move";
import { situationOf } from "./visit-words";
import { Warnings } from "./warnings";

const words = agenda.reschedule;

interface VisitPanelProps {
  appointment: StaffAppointment;
  isBlocked: boolean;
  move: MoveForm;
  bufferMinutes: Minutes;
  onChange: () => void;
  onClose: () => void;
}

/** Uma consulta tocada na semana: quem é, abrir e remarcar. O resto se resolve com ela aberta. */
export function VisitPanel({ appointment, isBlocked, move, bufferMinutes, onChange, onClose }: VisitPanelProps) {
  const { id, patient, kind, mode, status } = appointment;
  const isAutomatic = useAutomaticMessages();
  const isMoving = move.moving?.id === id;
  const moved = move.moved?.id === id ? move.moved : null;
  const canTell = moved !== null || (isMoving && move.slot !== null && !move.check?.collides);
  /** Desistiu de remarcar: o foco volta ao botão que começou. */
  const [hasGivenUp, setGivenUp] = useState(false);
  const wasMissed = status === "no_show";
  const type = [appointmentWords.type(kind, mode), situationOf(appointment)].filter(Boolean).join(". ");
  return (
    <Panel
      title={patient.name}
      onClose={onClose}
      about={
        <div>
          <p className={styles.when}>
            <b>{visitWords.when(moved?.to ?? appointment)}</b>
          </p>
          {moved && <p className={styles.soft}>{words.from(moved.from)}</p>}
          <p className={styles.soft}>{type}</p>
          {isBlocked && <p className={styles.problem}>{agenda.insideBlock}</p>}
        </div>
      }
    >
      {moved && <Done>{words.done(moved.to)}</Done>}
      {isMoving && <Destination appointment={appointment} move={move} bufferMinutes={bufferMinutes} />}
      {/* Uma peça só, antes e depois de mudar: é ela que lembra que a mensagem abriu e pergunta se foi. */}
      {canTell && (
        <SendMessage
          look="main"
          wide
          appointmentId={id}
          kind="rescheduled"
          label={moved ? undefined : words.submitAndTell}
          before={moved ? undefined : move.save}
          onSent={onChange}
        />
      )}
      {isMoving ? (
        <>
          {!canTell && (
            <Button wide disabled>
              {move.slot ? words.submitAndTell : booking.time.pickTime}
            </Button>
          )}
          <div className={styles.links}>
            {/* Com o envio automático a pessoa é avisada de todo jeito: esta opção mentiria. */}
            {!isAutomatic && (
              <Button
                look="text"
                disabled={!canTell}
                waiting={move.isWorking ? system.working : null}
                reserve={[system.working]}
                onClick={() => void move.save()}
              >
                {words.submitOnly}
              </Button>
            )}
            <Button
              look="text"
              onClick={() => {
                setGivenUp(true);
                move.stop();
              }}
            >
              {words.keep}
            </Button>
          </div>
        </>
      ) : (
        <>
          {wasMissed && (
            <Button wide autoFocus={hasGivenUp} onClick={() => move.start(appointment)}>
              {words.open}
            </Button>
          )}
          {!wasMissed && !moved && (
            <ButtonLink wide to={paths.visit(id)}>
              {today.next.open}
            </ButtonLink>
          )}
          <div className={styles.links}>
            {(wasMissed || moved) && (
              <ButtonLink look="quiet" to={paths.visit(id)}>
                {today.next.open}
              </ButtonLink>
            )}
            {status === "confirmed" && (
              <Button look="quiet" autoFocus={hasGivenUp} onClick={() => move.start(appointment)}>
                {words.open}
              </Button>
            )}
            <ButtonLink look="text" to={paths.patient(patient.id)}>
              {visitWords.seePatient}
            </ButtonLink>
          </div>
          {wasMissed && <SendMessage appointmentId={id} kind="missed" onSent={onChange} />}
        </>
      )}
    </Panel>
  );
}

interface DestinationProps {
  appointment: StaffAppointment;
  move: MoveForm;
  bufferMinutes: Minutes;
}

/** Para onde vai. A peça da hora nova já aparece na semana, e tocar num vazio de lá também escolhe. */
function Destination({ appointment, move, bufferMinutes }: DestinationProps) {
  const { days, slot, check, problem } = move;
  const isEmpty = days?.length === 0;
  const start = useRef<HTMLDivElement>(null);
  // O botão que abriu sumiu: o foco vem para o que tomou o lugar dele.
  useEffect(() => start.current?.focus({ preventScroll: true }), []);
  return (
    <div
      ref={start}
      tabIndex={-1}
      role="group"
      aria-label={words.title(appointment.patient.name)}
      className={styles.pick}
    >
      <SlotPicker
        days={days ?? []}
        value={slot}
        same={appointment}
        isLoading={days === null}
        problem={isEmpty ? (problem ?? visitWords.followUp.empty) : null}
        onChange={move.choose}
      />
      <div>
        {slot && <p>{words.to(slot)}</p>}
        <Warnings check={check} bufferMinutes={bufferMinutes} problem={isEmpty ? null : problem} />
      </div>
    </div>
  );
}
