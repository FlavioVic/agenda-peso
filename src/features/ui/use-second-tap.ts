import { type MouseEvent, useCallback, useEffect, useRef } from "react";

/** Quem toca duas vezes por hábito termina dentro disto. Quem leu a tela nova, não. */
const HABIT = 500;

/**
 * O segundo toque de um toque duplo cai no botão que nasceu no mesmo lugar, e pularia uma pergunta que ninguém viu.
 * Logo depois que a tela muda, o toque não vale.
 */
export function useSecondTap(screenId: string) {
  const known = useRef(screenId);
  const changedAt = useRef(-Infinity);
  useEffect(() => {
    if (known.current === screenId) return;
    known.current = screenId;
    changedAt.current = performance.now();
  }, [screenId]);
  return useCallback((event: MouseEvent) => {
    if (performance.now() - changedAt.current >= HABIT) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);
}
