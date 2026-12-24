"use client";

import { useId, useState } from "react";
import type { Slot, StaffAppointment } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { booking } from "@/content/booking";
import { visit as words } from "@/content/visit";
import { addDays, slotAt } from "@/domain/scheduling/time";
import { useGateway, useNow } from "@/features/shell";
import { SendMessage } from "@/features/staff/shell";
import { Button, ChooseOne, Unfold } from "@/features/ui";
import { daysAround, RETURNS, suggest } from "./pick-slot";
import { SlotPicker } from "./slot-picker";
import { useFreeSlots } from "./use-free-slots";
import { useShown } from "./use-shown";
import styles from "./actions.module.css";
import { Done } from "./done";

/** No fim de quase toda consulta. Abre com trinta dias, o mesmo dia da semana e a mesma hora: o segundo toque marca. */
const USUAL = RETURNS[1];

interface FollowUpProps {
  appointment: StaffAppointment;
  isMain: boolean;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
  onDone: () => void;
}

export function FollowUp({ appointment, isMain, isOpen, onToggle, onDone }: FollowUpProps) {
  const gateway = useGateway("staff");
  const today = slotAt(useNow()).day;
  const id = useId();
  const [after, setAfter] = useState<number>(USUAL);
  const [attempt, setAttempt] = useState("");
  const [made, setMade] = useState<{ id: string; slot: Slot } | null>(null);
  const panel = useShown(isOpen);
  const { days, slot, setSlot, search, run, isWorking, problem, setProblem } = useFreeSlots();
  const { start } = appointment;
  const like = { day: appointment.day, start };

  const look = (wanted: number) => {
    setAfter(wanted);
    const target = addDays(today, wanted);
    void search({ kind: "return", ...daysAround(today, wanted) }, (found) => suggest(found, target, like));
  };

  const open = () => {
    onToggle(!isOpen);
    if (isOpen) return;
    // Uma chave por tentativa: se a resposta se perder, o segundo toque não marca duas vezes.
    setAttempt(crypto.randomUUID());
    look(USUAL);
  };

  const book = () =>
    run(async () => {
      if (!slot) return;
      const { patient, mode } = appointment;
      const input = { ...slot, kind: "return", mode, patient: { id: patient.id }, idempotencyKey: attempt } as const;
      const result = await gateway.createAppointment(input);
      if (!result.ok) return setProblem(agenda.fitIn.errors[result.error]);
      setMade({ id: result.value.id, slot });
      onToggle(false);
      onDone();
    });

  if (made) {
    return (
      <div>
        <Done>{words.followUp.done(made.slot)}</Done>
        <SendMessage appointmentId={made.id} kind="booked" onSent={onDone} />
      </div>
    );
  }
  return (
    <div className={isMain ? styles.whole : undefined}>
      <Button look={isMain && !isOpen ? "main" : "quiet"} wide aria-expanded={isOpen} aria-controls={id} onClick={open}>
        {words.followUp.open}
      </Button>
      <Unfold id={id} isOpen={isOpen}>
        <div ref={panel} className={styles.panel}>
          <ChooseOne
            legend={words.followUp.open}
            layout="row"
            options={RETURNS.map((days) => ({ id: String(days), label: words.followUp.after(days) }))}
            value={String(after)}
            onChange={(chosen) => look(Number(chosen))}
          />
          <SlotPicker
            days={days ?? []}
            value={slot}
            same={like}
            isLoading={days === null}
            problem={days?.length === 0 ? (problem ?? words.followUp.empty) : problem}
            onChange={setSlot}
          />
          <Button
            wide
            disabled={!slot}
            waiting={isWorking ? booking.person.submitting : null}
            onClick={() => void book()}
          >
            {slot ? words.followUp.submit(slot) : booking.time.pickTime}
          </Button>
        </div>
      </Unfold>
    </div>
  );
}
