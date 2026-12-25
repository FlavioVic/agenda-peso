"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { PatientAppointment, SubmissionInput } from "@/application/contracts";
import { isReadyToSend } from "@/domain/intake/validation";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway, useNow } from "@/features/shell";

/**
 * O que já dá para mandar sem responder o resto. Só se pergunta quando há rascunho, e num aparelho trancado a resposta
 * vem sem nenhuma resposta de saúde dentro.
 */
export function useDraft(appointment: PatientAppointment | null) {
  const gateway = useGateway("patient");
  const today = slotAt(useNow()).day;
  const [ready, setReady] = useState<SubmissionInput | null>(null);
  const hasDraft = appointment?.intake === "draft";

  const take = useEffectEvent((state: Awaited<ReturnType<typeof gateway.intake>>) => {
    if (!appointment || !state.ok) return;
    const { answers, revision, consent } = state.value;
    const isReady = consent.acceptedAt !== null && isReadyToSend(answers, { mode: appointment.mode, today });
    if (isReady) setReady({ answers, revision });
  });
  useEffect(() => {
    if (!hasDraft) return;
    // Falhou: a pessoa ainda tem "Continuar respondendo", que leva ao mesmo lugar.
    gateway.intake().then(take, () => {});
  }, [gateway, hasDraft]);

  return { ready: hasDraft ? ready : null, forget: () => setReady(null) };
}
