"use client";

import { useRef, useState } from "react";
import type { DayStarts, Slot, VisitKind } from "@/application/contracts";
import { system } from "@/content/system";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";

/** As horas livres de um pedaço da agenda, com uma já escolhida. */
export function useFreeSlots() {
  const gateway = useGateway("staff");
  const action = useAction();
  const { setProblem } = action;
  const [days, setDays] = useState<DayStarts[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);
  const latest = useRef(0);

  const search = async (
    input: { kind: VisitKind; from: string; days: number },
    choose: (days: DayStarts[]) => Slot | null,
  ) => {
    // Trocou o prazo antes de a resposta chegar: só a última conta.
    const turn = ++latest.current;
    setDays(null);
    setSlot(null);
    setProblem(null);
    try {
      const found = await gateway.freeSlots(input);
      if (turn !== latest.current) return;
      setDays(found);
      setSlot(choose(found));
    } catch {
      if (turn !== latest.current) return;
      setDays([]);
      setProblem(navigator.onLine ? system.unexpected : system.offline);
    }
  };

  return { ...action, days, slot, setSlot, search };
}
