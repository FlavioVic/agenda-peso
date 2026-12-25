"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { historySlot } from "@/features/shell";
import type { Direction } from "@/features/ui";

export type Step = "time" | "person" | "privacy" | "booked";

const ORDER: readonly Step[] = ["time", "person", "privacy", "booked"];
const kept = historySlot<Step>("booking");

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
    const to = kept.read(event.state);
    if (to && !onReturn(to)) show(to);
  });

  const open = useEffectEvent(() => {
    // Recarregou depois de marcar: a consulta existe. No meio do caminho, o que estava escrito se perdeu: volta à hora.
    if (kept.read() !== "booked" || !onReturn("booked")) kept.write("time");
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
      kept.write(to, how === "push" ? "pushState" : "replaceState");
      show(to);
    },
    back: () => window.history.back(),
  };
}
