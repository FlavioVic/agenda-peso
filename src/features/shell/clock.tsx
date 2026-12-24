"use client";

import { createContext, use, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { Instant } from "@/application/contracts";
import { createMinuteClock, startOfMinute } from "./minute-clock";

const ClockContext = createContext<Instant | null>(null);

interface ClockProviderProps {
  /** Hora do servidor ao montar a página. A primeira pintura no navegador repete a do HTML. */
  initial: Instant;
  /** De onde vem a hora, em milissegundos. Os testes trocam. */
  read?: () => number;
  children: ReactNode;
}

export function ClockProvider({ initial, read = Date.now, children }: ClockProviderProps) {
  const clock = useMemo(() => createMinuteClock(read), [read]);
  const now = useSyncExternalStore(clock.subscribe, clock.now, () => startOfMinute(Date.parse(initial)));
  return <ClockContext value={now}>{children}</ClockContext>;
}

/** O minuto atual. A tela que usa se redesenha quando ele vira. */
export function useNow(): Instant {
  const now = use(ClockContext);
  if (!now) throw new Error("Falta um ClockProvider acima desta tela.");
  return now;
}
