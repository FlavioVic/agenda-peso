import { useEffect, useRef, useState } from "react";

/** A barra presa cobre a lista ou já está no fim dela? Só no primeiro caso precisa de sombra atrás. */
export function useStuck() {
  const end = useRef<HTMLSpanElement>(null);
  const [isStuck, setStuck] = useState(false);
  useEffect(() => {
    if (!end.current) return;
    const observer = new IntersectionObserver(([entry]) => entry && setStuck(!entry.isIntersecting));
    observer.observe(end.current);
    return () => observer.disconnect();
  }, []);
  return { end, isStuck };
}
