"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Direction } from "@/features/ui";
import { type Place, rankOf, samePlace } from "./flow";

const KEY = "intake";
const remember = (place: Place) => ({ ...(window.history.state as object | null), [KEY]: place });
const recall = (state: unknown) => (state as Record<string, Place | undefined> | null)?.[KEY];

/**
 * Onde a pessoa está, com uma entrada no histórico por passo: o voltar do celular volta uma pergunta, em vez de fechar
 * tudo. `onMove` roda em qualquer mudança, venha do botão ou do navegador.
 */
export function usePlace(first: Place, onMove: (from: Place, to: Place) => void) {
  const [{ place, direction }, setShown] = useState<{ place: Place; direction: Direction }>({
    place: first,
    direction: "forward",
  });
  const current = useRef(first);
  const isSent = useRef(false);

  const show = (to: Place) => {
    const from = current.current;
    const direction = rankOf(to) < rankOf(from) ? "back" : "forward";
    current.current = to;
    setShown({ place: to, direction });
    onMove(from, to);
  };

  const pop = useEffectEvent((event: PopStateEvent) => {
    const stored = recall(event.state);
    if (!stored) return;
    // Depois de mandar, a conversa acabou: voltar mostra a lista, e não a última pergunta com "Mandar".
    const isOver = isSent.current && !(stored.view === "question" && stored.fixing) && stored.view !== "done";
    const to: Place = isOver ? { view: "review" } : stored;
    if (samePlace(to, current.current)) window.history.back();
    else show(to);
  });

  useEffect(() => {
    window.history.replaceState(remember(current.current), "");
    const listen = (event: PopStateEvent) => pop(event);
    window.addEventListener("popstate", listen);
    return () => window.removeEventListener("popstate", listen);
  }, []);

  /** Só a frente ganha entrada nova. Voltar pelo botão troca a que está aberta. */
  const go = (to: Place, entry: "new" | "same" = "new") => {
    isSent.current ||= to.view === "done";
    window.history[entry === "new" ? "pushState" : "replaceState"](remember(to), "");
    show(to);
  };

  return { place, direction, go };
}
