"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Day, Minutes } from "@/application/contracts";
import { historySlot } from "@/features/shell";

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

const stored = historySlot<Place>("agenda");

/**
 * Em que semana, em que dia e com o que aberto. Abrir é uma entrada no histórico, no mesmo endereço: o voltar do celular
 * fecha. Quem abre uma consulta e volta encontra a semana em que estava.
 */
export function usePlace(first: Pick<Place, "monday" | "day">) {
  const [place, setPlace] = useState<Place>({ ...first, open: null });
  /** A entrada aberta é de um painel. Só o histórico não basta: ao buscar a página de novo, o roteador apaga o que é nosso. */
  const hasEntry = useRef(false);

  const restore = useEffectEvent(() => {
    const kept = stored.read();
    if (!kept) return;
    // O que estava escrito num formulário se perdeu: ele não reabre vazio.
    const isForm = kept.open?.name === "fitIn" || kept.open?.name === "newBlock";
    setPlace(isForm ? { ...kept, open: null } : kept);
  });

  /** Voltar fecha, mas não desfaz a semana nem o dia que se escolheu com o painel aberto. */
  const pop = useEffectEvent((event: PopStateEvent) => {
    const next = { ...place, open: stored.read(event.state)?.open ?? null };
    hasEntry.current = next.open !== null;
    stored.write(next);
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
    hasEntry.current ||= next.open !== null;
    stored.write(next, change.open && !place.open ? "pushState" : "replaceState");
    setPlace(next);
  };
  /** Quem veio da ficha chega com o encaixe aberto, sem entrada a mais no histórico: fechar volta para ela. */
  const arrive = (open: Extract<Open, { name: "fitIn" }>) => {
    const next = { ...place, day: open.day, open };
    hasEntry.current = true;
    stored.write(next);
    setPlace(next);
  };
  const close = () => {
    if (!place.open) return;
    // Recarregou com o painel aberto: não há entrada anterior nossa para onde voltar.
    if (hasEntry.current || stored.read()?.open) window.history.back();
    else setPlace({ ...place, open: null });
  };
  return { place, move, arrive, close };
}
