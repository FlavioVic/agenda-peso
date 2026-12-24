import type { Instant } from "@/application/contracts";

const MINUTE = 60_000;

export const startOfMinute = (milliseconds: number): Instant =>
  new Date(Math.floor(milliseconds / MINUTE) * MINUTE).toISOString();

/** Avisa quem assina a cada virada de minuto, e logo que a aba volta a aparecer. Escondida, não acorda. */
export function createMinuteClock(read: () => number) {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const wake = () => {
    clearTimeout(timer);
    if (document.hidden) return;
    for (const listener of listeners) listener();
    timer = setTimeout(wake, MINUTE - (read() % MINUTE));
  };

  return {
    now: () => startOfMinute(read()),
    subscribe(listener: () => void) {
      if (listeners.size === 0) {
        document.addEventListener("visibilitychange", wake);
        wake();
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", wake);
      };
    },
  };
}
