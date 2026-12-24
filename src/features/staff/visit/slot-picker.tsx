"use client";

import { useState } from "react";
import type { DayStarts, Slot } from "@/application/contracts";
import { booking } from "@/content/booking";
import { visit as words } from "@/content/visit";
import { Days, Hours } from "@/features/ui";
import { groupStarts, nearestStart } from "./pick-slot";

interface SlotPickerProps {
  days: DayStarts[];
  value: Slot | null;
  /** A hora de sempre desta pessoa. */
  same: Slot;
  isLoading: boolean;
  problem?: string | null;
  onChange: (slot: Slot) => void;
}

const { groups, periods } = booking.time;

/** Dia e hora livres do painel. Trocar o dia mantém a hora, ou a livre mais perto dela. */
export function SlotPicker({ days, value, same, isLoading, problem, onChange }: SlotPickerProps) {
  // A hora que a pessoa pediu, e não a que sobrou no dia anterior da faixa.
  const [wanted, setWanted] = useState(same.start);
  const starts = days.find(({ day }) => day === value?.day)?.starts ?? [];
  const byPeriod = groupStarts(starts, same.start);
  return (
    <>
      <Days
        legend={groups.days}
        days={days.map(({ day, starts }) => ({ day, isFree: starts.length > 0 }))}
        value={value?.day ?? null}
        nameOf={({ day, isFree }) => (isFree ? booking.time.day(day) : booking.time.dayWithoutTimes(day))}
        earlier={booking.time.earlierDays}
        later={booking.time.laterDays}
        isLoading={isLoading}
        onChange={(day) => {
          const free = days.find((option) => option.day === day)?.starts ?? [];
          const start = nearestStart(free, wanted);
          if (start !== null) onChange({ day, start });
        }}
      />
      <Hours
        legend={groups.times}
        groups={[
          { label: words.followUp.sameTime, starts: byPeriod.same },
          { label: periods.morning, starts: byPeriod.morning },
          { label: periods.afternoon, starts: byPeriod.afternoon },
          { label: periods.evening, starts: byPeriod.evening },
        ]}
        value={value?.start ?? null}
        isLoading={isLoading}
        problem={problem}
        onChange={(start) => {
          setWanted(start);
          if (value) onChange({ day: value.day, start });
        }}
      />
    </>
  );
}
