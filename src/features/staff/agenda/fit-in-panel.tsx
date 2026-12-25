"use client";

import { useId } from "react";
import type { DayAgenda, Minutes, Slot } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { booking, kindNames, modeNames } from "@/content/booking";
import { consent } from "@/content/consent";
import { capitalize, longDay, longSlot } from "@/content/format";
import { MODES, VISIT_KINDS } from "@/domain/scheduling/types";
import { SendMessage } from "@/features/staff/shell";
import { Done } from "@/features/staff/visit/done";
import { Button, ChooseOne, Days, HourField, Stack, Unfold } from "@/features/ui";
import { FindPerson } from "./find-person";
import { Panel } from "./panel";
import styles from "./panel.module.css";
import type { Open } from "./use-place";
import type { FitInForm } from "./use-fit-in";
import { Warnings } from "./warnings";

const words = agenda.fitIn;
const { groups } = booking.time;

interface FitInPanelProps {
  form: FitInForm;
  slot: Extract<Open, { name: "fitIn" }>;
  days: DayAgenda[];
  today: Slot;
  bufferMinutes: Minutes;
  onSlot: (change: Partial<Extract<Open, { name: "fitIn" }>>) => void;
  onSent: () => void;
  onClose: () => void;
}

/** Encaixar: a hora já veio do toque, falta dizer quem. Fora do expediente ou sobre bloqueio avisa, e deixa. */
export function FitInPanel(props: FitInPanelProps) {
  const { form, slot, days, today, bufferMinutes, onSlot, onSent, onClose } = props;
  const { made, check, kind, mode, known, newcomer, isWorking, problem, write } = form;
  const { day, start, isPicking = false } = slot;
  const id = useId();

  if (made) {
    return (
      <Panel title={made.name} onClose={onClose}>
        <Done>{words.done(made.name, made.slot)}</Done>
        <SendMessage look="main" wide appointmentId={made.id} kind="booked" onSent={onSent} />
        <Button look="text" onClick={onClose}>
          {consent.readLess}
        </Button>
      </Panel>
    );
  }

  return (
    <Panel title={words.title} onClose={onClose}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!check?.collides) void form.book();
        }}
      >
        <Stack>
          <div>
            <div className={styles.line}>
              <p className={styles.time}>{capitalize(start === null ? longDay(day) : longSlot({ day, start }))}</p>
              <Button
                look="text"
                aria-label={booking.person.changeTimeName}
                aria-expanded={isPicking}
                aria-controls={id}
                onClick={() => onSlot({ isPicking: !isPicking })}
              >
                {booking.person.changeTime}
              </Button>
            </div>
            <Unfold id={id} isOpen={isPicking}>
              <div className={styles.pick}>
                <Days
                  legend={groups.days}
                  days={days.map((agenda) => ({ day: agenda.day, isFree: agenda.day >= today.day }))}
                  value={day}
                  nameOf={({ day }) => agenda.day(day)}
                  earlier={booking.time.earlierDays}
                  later={booking.time.laterDays}
                  onChange={(day) => onSlot({ day })}
                />
                <HourField label={groups.times} value={start} onChange={(start) => onSlot({ start })} />
              </div>
            </Unfold>
            <Warnings check={check} bufferMinutes={bufferMinutes} problem={problem} />
          </div>
          <FindPerson form={form} />
          <Stack gap="tight">
            <ChooseOne
              legend={groups.kind}
              layout="row"
              options={VISIT_KINDS.map((id) => ({ id, label: kindNames[id] }))}
              value={kind}
              onChange={(kind) => write({ kind })}
            />
            <ChooseOne
              legend={groups.mode}
              layout="row"
              options={MODES.map((id) => ({ id, label: modeNames[id] }))}
              value={mode}
              onChange={(mode) => write({ mode })}
            />
          </Stack>
          <Button
            type="submit"
            wide
            disabled={start === null || check?.collides || !(known ?? newcomer)}
            waiting={isWorking ? booking.person.submitting : null}
            reserve={[booking.person.submitting]}
          >
            {start === null ? booking.time.pickTime : words.submit({ day, start })}
          </Button>
        </Stack>
      </form>
    </Panel>
  );
}
