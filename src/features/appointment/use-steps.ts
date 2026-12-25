"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Direction } from "@/features/ui";

export type Step = "visit" | "unlock";

const KEY = "appointment";
/** O roteador guarda o que é dele no mesmo lugar: o nosso passo entra ao lado. */
const remember = (step: Step) => ({ ...(window.history.state as object | null), [KEY]: step });
const recall = (state: unknown) => (state as Record<string, Step | undefined> | null)?.[KEY];

/** Os 4 números são um passo com entrada no histórico: o voltar do celular traz a consulta de volta. */
export function useSteps() {
  const [{ step, direction }, setShown] = useState<{ step: Step; direction: Direction }>({
    step: "visit",
    direction: "forward",
  });
  const pop = useEffectEvent(({ state }: PopStateEvent) => {
    const to = recall(state);
    if (to) setShown({ step: to, direction: to === "visit" ? "back" : "forward" });
  });

  useEffect(() => {
    // Recarregou no meio dos números: volta à consulta.
    window.history.replaceState(remember("visit"), "");
    const listen = (event: PopStateEvent) => pop(event);
    window.addEventListener("popstate", listen);
    return () => window.removeEventListener("popstate", listen);
  }, []);

  return {
    step,
    direction,
    openUnlock() {
      window.history.pushState(remember("unlock"), "");
      setShown({ step: "unlock", direction: "forward" });
    },
    back: () => window.history.back(),
  };
}
