"use client";

import { useState } from "react";
import type { Instant, IntakeState, PatientAppointment } from "@/application/contracts";
import { appointment as appointmentWords } from "@/content/appointment";
import { intake } from "@/content/intake";
import { system } from "@/content/system";
import { whatsappUrl } from "@/domain/notices/whatsapp";
import { slotAt } from "@/domain/scheduling/time";
import { paths, useGateway, useNow } from "@/features/shell";
import { Stage } from "@/features/stage";
import { Button, ButtonLink, DigitsField, Screen } from "@/features/ui";
import type { Closed } from "./use-intake";

const LENGTH = 4;

interface GateProps {
  appointment: PatientAppointment;
  reason: Closed;
  onOpen: (state: IntakeState) => void;
  onClosed: (reason: Closed) => void;
}

/** O que aparece quando as respostas não abrem: faltam os 4 números, ou já não dá mais para responder. */
export function Gate({ appointment, reason, onOpen, onClosed }: GateProps) {
  const gateway = useGateway("patient");
  const now = useNow();
  const { practicePhone } = appointment;
  const [digits, setDigits] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isOpening, setOpening] = useState(false);
  /** Errou demais: até lá o servidor nem confere. */
  const [lockedUntil, setLockedUntil] = useState<Instant | null>(null);
  const isWaiting = lockedUntil !== null && now < lockedUntil;
  const { title, digits: label, submit, submitting, errors } = appointmentWords.unlock;

  const write = (typed: string) => {
    setDigits(typed);
    if (!isWaiting) setProblem(null);
  };

  const unlock = async () => {
    if (isWaiting) return;
    setOpening(true);
    setProblem(null);
    try {
      const unlocked = await gateway.unlockAnswers(digits);
      if (!unlocked.ok) {
        const until = unlocked.retryAt ? slotAt(unlocked.retryAt).start : null;
        setProblem(unlocked.error === "locked" ? errors.locked(until) : errors.wrong);
        setLockedUntil(unlocked.retryAt ?? null);
        // As casas voltam vazias: digitar de novo não pode esbarrar no número errado.
        return setDigits("");
      }
      const state = await gateway.intake();
      if (state.ok) onOpen(state.value);
      else onClosed(state.error);
    } catch {
      setProblem(navigator.onLine ? system.unexpected : system.offline);
    } finally {
      setOpening(false);
    }
  };

  const isLocked = reason === "needs_unlock";
  return (
    <Stage state={{ scene: "booked", minutes: appointment.start }}>
      {isLocked ? (
        <Screen
          isRoomy
          id="unlock"
          title={title}
          hasField
          onSubmit={() => void unlock()}
          action={
            isWaiting && practicePhone ? (
              <ButtonLink wide href={whatsappUrl(practicePhone)} target="_blank">
                {appointmentWords.talk}
              </ButtonLink>
            ) : (
              <Button
                type="submit"
                wide
                disabled={isWaiting || digits.length < LENGTH}
                waiting={isOpening ? submitting : null}
              >
                {submit}
              </Button>
            )
          }
        >
          <DigitsField label={label} length={LENGTH} value={digits} onChange={write} problem={problem} />
        </Screen>
      ) : (
        <Screen
          isRoomy
          id={reason}
          title={intake.errors[reason]}
          action={
            <ButtonLink wide to={paths.appointment}>
              {intake.done.seeAppointment}
            </ButtonLink>
          }
        />
      )}
    </Stage>
  );
}
