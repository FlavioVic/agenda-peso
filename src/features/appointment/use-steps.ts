"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { historySlot } from "@/features/shell";
import type { Direction } from "@/features/ui";

export type Step = "visit" | "unlock";

const kept = historySlot<Step>("appointment");

/** Os 4 números são um passo com entrada no histórico: o voltar do celular traz a consulta de volta. */
export function useSteps() {
  const [{ step, direction }, setShown] = useState<{ step: Step; direction: Direction }>({
    step: "visit",
    direction: "forward",
  });
  const pop = useEffectEvent(({ state }: PopStateEvent) => {
    const to = kept.read(state);
    if (to) setShown({ step: to, direction: to === "visit" ? "back" : "forward" });
  });

  useEffect(() => {
    // Recarregou no meio dos números: volta à consulta.
    kept.write("visit");
    const listen = (event: PopStateEvent) => pop(event);
    window.addEventListener("popstate", listen);
    return () => window.removeEventListener("popstate", listen);
  }, []);

  return {
    step,
    direction,
    openUnlock() {
      kept.write("unlock", "pushState");
      setShown({ step: "unlock", direction: "forward" });
    },
    back: () => window.history.back(),
    /** Resolvido. O pedido que vem logo atrás pode atropelar o voltar do navegador: a tela não espera por ele. */
    leaveUnlock() {
      setShown({ step: "visit", direction: "back" });
      window.history.back();
    },
  };
}
