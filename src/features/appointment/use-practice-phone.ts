"use client";

import { useEffect, useState } from "react";
import { useGateway } from "@/features/shell";

/** Sem consulta não veio o contato do consultório. Ele é público: é o mesmo da tela de marcar. */
export function usePracticePhone(isNeeded: boolean): string | null {
  const gateway = useGateway("patient");
  const [phone, setPhone] = useState<string | null>(null);
  useEffect(() => {
    if (!isNeeded) return;
    let isCurrent = true;
    gateway.bookingOptions().then(
      ({ practicePhone }) => isCurrent && setPhone(practicePhone),
      () => {},
    );
    return () => {
      isCurrent = false;
    };
  }, [gateway, isNeeded]);
  return phone;
}
