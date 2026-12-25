"use client";

import { useState } from "react";
import type { Day, Slot, StaffAppointment, WeekView } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { useGateway } from "@/features/shell";
import { nearestStart } from "@/features/staff/visit/pick-slot";
import { useFreeSlots } from "@/features/staff/visit/use-free-slots";
import { checkFitIn, type Sketch } from "./sketch";

const DAYS_AHEAD = 28;

/** Quem se está remarcando, e para onde. Mora acima do painel: tocar num vazio da semana também escolhe a hora nova. */
export function useMove({ days, bufferMinutes }: WeekView, today: Day, refresh: () => void) {
  const gateway = useGateway("staff");
  const free = useFreeSlots();
  const { slot, setSlot, run, setProblem } = free;
  const [moving, setMoving] = useState<StaffAppointment | null>(null);
  /** A hora de antes e a de agora, depois de mudar. */
  const [moved, setMoved] = useState<{ id: string; from: Slot; to: Slot } | null>(null);

  const start = (appointment: StaffAppointment) => {
    setMoving(appointment);
    setMoved(null);
    void free.search({ kind: appointment.kind, from: today, days: DAYS_AHEAD }, (found) => {
      const first = found.find(({ starts }) => starts.length > 0);
      const nearest = first ? nearestStart(first.starts, appointment.start) : null;
      return first && nearest !== null ? { day: first.day, start: nearest } : null;
    });
  };
  const stop = () => {
    setMoving(null);
    setSlot(null);
    setProblem(null);
  };
  const choose = (chosen: Slot) => {
    setProblem(null);
    setSlot(chosen);
  };

  const visit = moving && slot ? { ...slot, end: slot.start + moving.end - moving.start } : null;
  const check = moving && visit ? checkFitIn(days, visit.day, visit, bufferMinutes, moving.id) : null;
  const sketch: Sketch | null =
    moving && visit ? { type: "visit", name: moving.patient.name, collides: check?.collides ?? false, ...visit } : null;

  /** `false` quando não mudou: quem pediu "Mudar e avisar" não abre mensagem nenhuma. */
  const save = async () => {
    const isMoved = await run(async () => {
      if (!moving || !slot || check?.collides) return false;
      const result = await gateway.reschedule(moving.id, slot);
      if (result.ok) {
        setMoved({ id: moving.id, from: { day: moving.day, start: moving.start }, to: slot });
        stop();
      } else {
        setProblem(agenda.reschedule.errors[result.error]);
      }
      // Quem chegou antes naquela hora também aparece na semana.
      if (result.ok || result.error === "slot_taken") refresh();
      return result.ok;
    });
    return isMoved ?? false;
  };

  const forget = () => {
    stop();
    setMoved(null);
  };
  return { ...free, moving, moved, check, sketch, start, stop, choose, save, forget };
}

export type MoveForm = ReturnType<typeof useMove>;
