"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Direction } from "@/features/ui";

export type Step = "time" | "person" | "privacy" | "booked";

const ORDER: readonly Step[] = ["time", "person", "privacy", "booked"];
const KEY = "booking";
/** O roteador guarda o que é dele no mesmo lugar: o nosso passo entra ao lado. */
const remember = (step: Step) => ({ ...(window.history.state as object | null), [KEY]: step });
const recall = (state: unknown) => (state as Record<string, Step | undefined> | null)?.[KEY];

interface StepsOptions {
  /** A pessoa voltou a um passo que não vale mais. Devolva `true` para a tela não mudar. */
  onReturn: (to: Step) => boolean;
}

/** Um passo é uma entrada no histórico, no mesmo endereço: o voltar do celular volta um passo, e não a página. */
export function useSteps({ onReturn }: StepsOptions) {
  const [{ step, direction }, setShown] = useState<{ step: Step; direction: Direction }>({
    step: "time",
    direction: "forward",
  });

  const show = (to: Step) =>
    setShown((from) => ({ step: to, direction: ORDER.indexOf(to) < ORDER.indexOf(from.step) ? "back" : "forward" }));

  const pop = useEffectEvent((event: PopStateEvent) => {
    const to = recall(event.state);
    if (to && !onReturn(to)) show(to);
  });

  const open = useEffectEvent(() => {
    // Recarregou depois de marcar: a consulta existe. No meio do caminho, o que estava escrito se perdeu: volta à hora.
    if (recall(window.history.state) !== "booked" || !onReturn("booked"))
      window.history.replaceState(remember("time"), "");
  });

  useEffect(() => {
    open();
    const listen = (event: PopStateEvent) => pop(event);
    window.addEventListener("popstate", listen);
    return () => window.removeEventListener("popstate", listen);
  }, []);

  return {
    step,
    direction,
    /** Avança com entrada nova. `replace` troca a que está aberta, para não se voltar a ela. */
    go(to: Step, how: "push" | "replace" = "push") {
      window.history[how === "push" ? "pushState" : "replaceState"](remember(to), "");
      show(to);
    },
    back: () => window.history.back(),
  };
}
