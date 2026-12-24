"use client";

import { useEffect, useRef } from "react";
import { system } from "@/content/system";
import { Stage } from "@/features/stage";
import { Screen } from "@/features/ui";

interface OpeningLinkProps {
  /** Recebe o que veio depois do `#`, ou nada. Quem troca pelo cookie e segue adiante é a rota. */
  onToken: (token: string) => void;
}

/**
 * A porta do link privado. O segredo sai do endereço antes de qualquer outra coisa: dali ele iria parar no histórico, num
 * print ou no link que a pessoa copia da barra.
 */
export function OpeningLink({ onToken }: OpeningLinkProps) {
  const isRead = useRef(false);
  useEffect(() => {
    if (isRead.current) return;
    isRead.current = true;
    const token = window.location.hash.slice(1);
    window.history.replaceState(window.history.state, "", window.location.pathname);
    onToken(token);
  }, [onToken]);

  return (
    <Stage state={{ scene: "booked", minutes: 540 }}>
      <Screen id="opening-link" title={system.openingLink.loading} />
    </Stage>
  );
}
