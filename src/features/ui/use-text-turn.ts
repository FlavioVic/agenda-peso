import { useEffect, useState, type ReactNode } from "react";
import { TIME } from "@/design/tokens";

export type Direction = "forward" | "back";

/** Trocar de novo antes disto é repetir o gesto: sem espera e sem luz passando. */
const REPEATED = 1000;

interface Text {
  id: string;
  children: ReactNode;
}

/**
 * Guarda o texto que sai pelo tempo de ele sair. Uma troca no meio da outra não espera: o que estava saindo some, o que
 * estava entrando passa a sair.
 */
export function useTextTurn(id: string, children: ReactNode) {
  const [current, setCurrent] = useState<Text>({ id, children });
  const [leaving, setLeaving] = useState<Text | null>(null);
  const [turns, setTurns] = useState(0);
  const [isRecent, setRecent] = useState(false);
  const [isQuick, setQuick] = useState(false);

  if (current.id !== id) {
    // Rolada, a página volta ao alto num quadro só: as palavras antigas reapareceriam lá, por cima da ação.
    setLeaving(window.scrollY > 0 ? null : current);
    setCurrent({ id, children });
    setTurns(turns + 1);
    setQuick(isRecent);
    setRecent(true);
  } else if (current.children !== children) {
    setCurrent({ id, children });
  }

  useEffect(() => {
    if (turns === 0) return;
    const gone = setTimeout(() => setLeaving(null), TIME.textOut);
    const settled = setTimeout(() => setRecent(false), REPEATED);
    return () => {
      clearTimeout(gone);
      clearTimeout(settled);
    };
  }, [turns]);

  return { leaving, isTurning: turns > 0, isQuick };
}
