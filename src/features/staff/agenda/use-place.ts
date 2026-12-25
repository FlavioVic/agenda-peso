"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Day, Minutes } from "@/application/contracts";

/** O que está aberto ao lado da semana. No celular, no lugar do dia. */
export type Open =
  | { name: "fitIn"; day: Day; start: Minutes | null; isPicking?: boolean }
  | { name: "visit"; id: string }
  | { name: "block"; id: string; day: Day }
  | { name: "newBlock" };

export interface Place {
  monday: Day;
  /** O dia à vista no celular. */
  day: Day;
  open: Open | null;
}

const KEY = "agenda";
/** O roteador guarda o que é dele no mesmo lugar: o nosso entra ao lado. */
const remember = (place: Place) => ({ ...(window.history.state as object | null), [KEY]: place });
const recall = (state: unknown) => (state as Record<string, Place | undefined> | null)?.[KEY];
const save = (place: Place, how: "pushState" | "replaceState" = "replaceState") =>
  window.history[how](remember(place), "");

/**
 * Em que semana, em que dia e com o que aberto. Abrir é uma entrada no histórico, no mesmo endereço: o voltar do celular
 * fecha. Quem abre uma consulta e volta encontra a semana em que estava.
 */
export function usePlace(first: Pick<Place, "monday" | "day">) {
  const [place, setPlace] = useState<Place>({ ...first, open: null });

  const restore = useEffectEvent(() => {
    const kept = recall(window.history.state);
    if (!kept) return;
    // O que estava escrito num formulário se perdeu: ele não reabre vazio.
    const isForm = kept.open?.name === "fitIn" || kept.open?.name === "newBlock";
    setPlace(isForm ? { ...kept, open: null } : kept);
  });

  /** Voltar fecha, mas não desfaz a semana nem o dia que se escolheu com o painel aberto. */
  const pop = useEffectEvent((event: PopStateEvent) => {
    const next = { ...place, open: recall(event.state)?.open ?? null };
    save(next);
    setPlace(next);
  });

  useEffect(() => {
    // Depois da primeira pintura, que tem que repetir a do servidor.
    const opened = requestAnimationFrame(() => restore());
    const listen = (event: PopStateEvent) => pop(event);
    window.addEventListener("popstate", listen);
    return () => {
      cancelAnimationFrame(opened);
      window.removeEventListener("popstate", listen);
    };
  }, []);

  const move = (change: Partial<Place>) => {
    const next = { ...place, ...change };
    save(next, change.open && !place.open ? "pushState" : "replaceState");
    setPlace(next);
  };
  const close = () => {
    if (!place.open) return;
    // Recarregou com o painel aberto: não há entrada anterior nossa para onde voltar.
    if (recall(window.history.state)?.open) window.history.back();
    else setPlace({ ...place, open: null });
  };
  return { place, move, close };
}
