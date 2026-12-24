"use client";

import { useState } from "react";
import { useGateway } from "@/features/shell";

interface Links {
  own: string;
  calendar: string;
}

/** O que a pessoa leva depois de marcar. A consulta já existe: se a rede cair aqui, só isto se pede de novo. */
export function useLinks() {
  const gateway = useGateway("patient");
  const [links, setLinks] = useState<Links | null>(null);
  /** `by_hand`: o navegador não deixou copiar, e o link aparece escrito para a pessoa segurar o dedo em cima. */
  const [copy, setCopy] = useState<"copied" | "by_hand" | null>(null);
  return {
    links,
    copy,
    async fetchLinks() {
      try {
        const [own, calendar] = await Promise.all([gateway.privateLink(), gateway.calendarHref()]);
        setLinks({ own, calendar });
      } catch {
        setLinks(null);
      }
    },
    async copyLink() {
      if (!links) return;
      try {
        await navigator.clipboard.writeText(links.own);
        setCopy("copied");
      } catch {
        setCopy("by_hand");
      }
    },
  };
}

export type BookedLinks = ReturnType<typeof useLinks>;
