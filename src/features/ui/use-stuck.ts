import { useEffect, useLayoutEffect, useRef, useState } from "react";

/**
 * A barra presa cobre a lista ou já está no fim dela? Só no primeiro caso precisa de sombra atrás. Quem observa a rolagem
 * responde um quadro depois; na troca de tela isso deixava a lista nova passar por cima da ação, então aqui se mede antes.
 */
export function useStuck(screenId: string) {
  const end = useRef<HTMLSpanElement>(null);
  const [isStuck, setStuck] = useState(false);
  useLayoutEffect(() => {
    // A tela nova começa do alto, onde quer que a anterior tenha parado.
    if (end.current) setStuck(end.current.getBoundingClientRect().top + window.scrollY > window.innerHeight);
  }, [screenId]);
  useEffect(() => {
    if (!end.current) return;
    const observer = new IntersectionObserver(([entry]) => entry && setStuck(!entry.isIntersecting));
    observer.observe(end.current);
    return () => observer.disconnect();
  }, []);
  return { end, isStuck };
}
