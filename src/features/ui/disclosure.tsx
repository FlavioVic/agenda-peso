"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { TIME } from "@/design/tokens";
import { Button } from "./button";
import { Unfold } from "./unfold";

interface DisclosureProps {
  /** O que o botão diz fechado e aberto: "Ler tudo", "Fechar". */
  open: string;
  close: string;
  startsOpen?: boolean;
  look?: "quiet" | "text";
  children: ReactNode;
}

/** Texto ou controles que só alguns querem ver: "Ler tudo", "Medidas". */
export function Disclosure({ open, close, startsOpen = false, look = "quiet", children }: DisclosureProps) {
  const [isOpen, setOpen] = useState(startsOpen);
  const [wasTouched, setTouched] = useState(false);
  const id = useId();

  useEffect(() => {
    if (!isOpen || !wasTouched) return;
    // Só depois de abrir ele tem altura para saber se coube na tela. Texto comprido se lê do começo: fica onde está.
    const opened = setTimeout(() => {
      const inside = document.getElementById(id);
      if (inside && inside.offsetHeight < window.innerHeight / 2) inside.scrollIntoView({ block: "nearest" });
    }, TIME.textIn);
    return () => clearTimeout(opened);
  }, [isOpen, wasTouched, id]);

  return (
    <div>
      <Button
        look={look}
        reserve={[open, close]}
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => {
          setTouched(true);
          setOpen((before) => !before);
        }}
      >
        {isOpen ? close : open}
      </Button>
      <Unfold id={id} isOpen={isOpen}>
        {children}
      </Unfold>
    </div>
  );
}
