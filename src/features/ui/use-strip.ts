import { useEffect, useRef, useState } from "react";

/** O que uma faixa que rola precisa saber: se dá para andar e se o escolhido está à vista. */
export function useStrip(chosen: unknown) {
  const strip = useRef<HTMLDivElement>(null);
  const isNew = useRef(true);
  const [ends, setEnds] = useState({ atStart: true, atEnd: true });

  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const measure = () => {
      const { scrollLeft, clientWidth, scrollWidth } = element;
      const next = { atStart: scrollLeft < 2, atEnd: scrollLeft + clientWidth > scrollWidth - 2 };
      setEnds((before) => (before.atStart === next.atStart && before.atEnd === next.atEnd ? before : next));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    // Os dias chegam depois, e a faixa não muda de tamanho quando enche: sem isto as setas não apareceriam.
    const filled = new MutationObserver(measure);
    filled.observe(element, { childList: true });
    element.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      filled.disconnect();
      element.removeEventListener("scroll", measure);
    };
  }, []);

  useEffect(() => {
    const element = strip.current;
    const word = element?.querySelector<HTMLElement>("input:checked")?.parentElement;
    // Já passou os dias antes de a página terminar de carregar: a faixa não volta sozinha debaixo do dedo.
    const hasMoved = isNew.current && element !== null && element.scrollLeft > 0;
    isNew.current = false;
    if (!element || !word || hasMoved) return;
    const { left, right } = word.getBoundingClientRect();
    const view = element.getBoundingClientRect();
    // Só a faixa anda. `scrollIntoView` mexeria também na página.
    if (left < view.left - 1 || right > view.right + 1) element.scrollLeft += left - view.left;
  }, [chosen]);

  const turnPage = (direction: 1 | -1) => strip.current?.scrollBy({ left: direction * strip.current.clientWidth });
  return { strip, ends, turnPage };
}
