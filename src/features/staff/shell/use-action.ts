"use client";

import { useCallback, useRef, useState } from "react";
import { system } from "@/content/system";

/**
 * Um pedido ao servidor por vez. Erro que lança é rede ou defeito: vira uma frase, e nada do que estava na tela some.
 */
export function useAction() {
  const [isWorking, setWorking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isBusy = useRef(false);

  const run = useCallback(async <T>(work: () => Promise<T>): Promise<T | undefined> => {
    if (isBusy.current) return undefined;
    isBusy.current = true;
    setWorking(true);
    setProblem(null);
    try {
      return await work();
    } catch {
      setProblem(navigator.onLine ? system.unexpected : system.offline);
      return undefined;
    } finally {
      isBusy.current = false;
      setWorking(false);
    }
  }, []);

  return { run, isWorking, problem, setProblem };
}
