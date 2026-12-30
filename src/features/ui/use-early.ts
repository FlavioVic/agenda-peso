"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * A página chega escrita e só acorda depois. Quem é rápido, o gerenciador de senhas e o navegador que devolve o que
 * havia no campo escrevem antes disso, e ninguém avisa: a senha estaria na tela com "Entrar" apagado. Ao acordar, o
 * campo conta o que já tem dentro.
 */
export function useEarly<Element extends HTMLElement>(
  element: RefObject<Element | null>,
  catchUp: (element: Element) => void,
) {
  const [first] = useState(() => catchUp);
  useEffect(() => {
    if (element.current) first(element.current);
  }, [element, first]);
}
