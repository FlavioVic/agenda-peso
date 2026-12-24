"use client";

import { useId, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Unfold } from "./unfold";

interface DisclosureProps {
  /** O que o botão diz fechado e aberto: "Ler tudo", "Fechar". */
  open: string;
  close: string;
  startsOpen?: boolean;
  children: ReactNode;
}

/** Texto ou controles que só alguns querem ver: "Ler tudo", "Medidas". */
export function Disclosure({ open, close, startsOpen = false, children }: DisclosureProps) {
  const [isOpen, setOpen] = useState(startsOpen);
  const id = useId();
  return (
    <div>
      <Button
        look="quiet"
        reserve={[open, close]}
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => setOpen((before) => !before)}
      >
        {isOpen ? close : open}
      </Button>
      <Unfold id={id} isOpen={isOpen}>
        {children}
      </Unfold>
    </div>
  );
}
