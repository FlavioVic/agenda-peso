"use client";

import { useId, useState } from "react";
import type { Slot, StaffAppointment } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { booking } from "@/content/booking";
import { system } from "@/content/system";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway, useNow } from "@/features/shell";
import { SendMessage, useAutomaticMessages } from "@/features/staff/shell";
import { Button, Unfold } from "@/features/ui";
import styles from "./actions.module.css";
import { Done } from "./done";
import { firstFree } from "./pick-slot";
import { SlotPicker } from "./slot-picker";
import { useFreeSlots } from "./use-free-slots";
import { useShown } from "./use-shown";

const DAYS_AHEAD = 21;
const words = agenda.reschedule;

interface RescheduleProps {
  appointment: StaffAppointment;
  isMain: boolean;
  isOpen: boolean;
  onToggle: (isOpen: boolean) => void;
  onDone: () => void;
}

/** Move a mesma consulta, com as mesmas respostas e o mesmo link. Depois de uma falta, é a ação principal. */
export function Reschedule({ appointment, isMain, isOpen, onToggle, onDone }: RescheduleProps) {
  const gateway = useGateway("staff");
  const today = slotAt(useNow()).day;
  const id = useId();
  const [moved, setMoved] = useState<Slot | null>(null);
  const panel = useShown(isOpen);
  const isAutomatic = useAutomaticMessages();
  const { days, slot, setSlot, search, run, isWorking, problem, setProblem } = useFreeSlots();
  const { kind, day, start } = appointment;

  const open = () => {
    onToggle(!isOpen);
    if (isOpen) return;
    setMoved(null);
    void search({ kind, from: today, days: DAYS_AHEAD }, (found) => firstFree(found, start));
  };

  const move = async () => {
    const isMoved = await run(async () => {
      if (!slot) return false;
      const result = await gateway.reschedule(appointment.id, slot);
      if (!result.ok) {
        setProblem(words.errors[result.error]);
        return false;
      }
      setMoved(slot);
      onToggle(false);
      onDone();
      return true;
    });
    return isMoved ?? false;
  };

  return (
    <div className={isMain || isOpen ? styles.whole : undefined}>
      {moved ? (
        <Done>{words.done(moved)}</Done>
      ) : (
        <Button
          look={isMain && !isOpen ? "main" : "quiet"}
          wide
          aria-expanded={isOpen}
          aria-controls={id}
          onClick={open}
        >
          {words.open}
        </Button>
      )}
      <Unfold id={id} isOpen={isOpen}>
        <div ref={panel} className={styles.panel}>
          <SlotPicker
            days={days ?? []}
            value={slot}
            same={{ day, start }}
            isLoading={days === null}
            problem={days?.length === 0 ? (problem ?? booking.time.empty) : problem}
            onChange={setSlot}
          />
          {slot && <p>{words.to(slot)}</p>}
        </div>
      </Unfold>
      {/* Uma peça só, antes e depois de mudar: é ela que lembra que a mensagem abriu e pergunta se foi. */}
      {(slot && isOpen) || moved ? (
        <SendMessage
          look="main"
          wide
          appointmentId={appointment.id}
          kind="rescheduled"
          label={moved ? undefined : words.submitAndTell}
          before={moved ? undefined : move}
          onSent={onDone}
        />
      ) : (
        isOpen && (
          <Button wide disabled>
            {booking.time.pickTime}
          </Button>
        )
      )}
      {isOpen && (
        <div className={styles.others}>
          {/* Com o envio automático a pessoa é avisada de todo jeito: esta opção mentiria. */}
          {!isAutomatic && (
            <Button
              look="text"
              disabled={!slot}
              waiting={isWorking ? system.working : null}
              reserve={[system.working]}
              onClick={() => void move()}
            >
              {words.submitOnly}
            </Button>
          )}
          <Button look="text" onClick={() => onToggle(false)}>
            {words.keep}
          </Button>
        </div>
      )}
    </div>
  );
}
