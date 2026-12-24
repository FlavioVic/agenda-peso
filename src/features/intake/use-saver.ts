"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { IntakeState } from "@/application/contracts";
import { useGateway } from "@/features/shell";
import { Saver } from "./saver";

/** Um `Saver` do começo ao fim da tela. Grava também quando a aba some, e assim que a internet volta. */
export function useSaver(start: IntakeState): Saver {
  const gateway = useGateway("patient");
  const [saver] = useState(() => new Saver(gateway, start));

  const flush = useEffectEvent(() => void saver.flush());
  useEffect(() => {
    const hide = () => document.hidden && flush();
    const online = () => flush();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("online", online);
      saver.stop();
    };
  }, [saver]);
  return saver;
}
