"use client";

import { useEffect, useRef } from "react";
import { TIME } from "@/design/tokens";

/** O que se abre no fim da folha rola até o botão que o termina: o segundo toque já está debaixo do dedo. */
export function useShown(isOpen: boolean) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const opened = setTimeout(() => panel.current?.scrollIntoView({ block: "nearest" }), TIME.textIn);
    return () => clearTimeout(opened);
  }, [isOpen]);
  return panel;
}
