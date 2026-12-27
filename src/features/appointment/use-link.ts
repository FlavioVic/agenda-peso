"use client";

import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import type { PatientAppointment } from "@/application/contracts";
import { booking } from "@/content/booking";
import { useGateway } from "@/features/shell";
import { copy } from "@/features/ui/copy";

type Copy = "copied" | "by_hand";

const never = () => () => {};
/** No servidor não se sabe se o aparelho compartilha: o botão chega depois, no fim da fila. */
const useCanShare = () =>
  useSyncExternalStore(
    never,
    () => typeof navigator.share === "function",
    () => false,
  );

/** O link que a pessoa leva daqui. `isOn` é falso enquanto não há o que guardar, e aí ninguém o pede. */
export function useLink(appointment: PatientAppointment | null, isOn: boolean) {
  const gateway = useGateway("patient");
  const [own, setOwn] = useState<string | null>(null);
  const [isNew, setNew] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  /** `by_hand`: o navegador não deixou copiar, e o link aparece escrito para a pessoa segurar o dedo em cima. */
  const [copied, setCopied] = useState<Copy | null>(null);
  const canShare = useCanShare();

  const fetchLink = () =>
    gateway.privateLink().then(
      (link) => {
        setOwn(link);
        setFailed(false);
      },
      () => setFailed(true),
    );
  const fetchOnce = useEffectEvent(() => own === null && void fetchLink());
  useEffect(() => {
    if (isOn) fetchOnce();
  }, [isOn]);

  const note = own && appointment && booking.booked.noteToSelf({ ...appointment, link: own });
  return {
    own,
    copy: copied,
    hasFailed,
    /** Trocado aqui, nesta visita. */
    isNew,
    canShare,
    /** Sem número: o WhatsApp abre a lista de conversas, e a pessoa escolhe a dela. */
    toWhatsapp: note ? `https://wa.me/?text=${encodeURIComponent(note)}` : null,
    fetchLink,
    /** O link foi trocado: o de antes não abre mais nada. */
    replace(link: string) {
      setOwn(link);
      setNew(true);
      setCopied(null);
    },
    async copyLink() {
      if (!own) return;
      setCopied((await copy(own)) ? "copied" : "by_hand");
    },
    async share() {
      if (!note) return;
      // Fechar a folha do sistema sem escolher ninguém também chega como erro.
      await navigator.share({ text: note }).catch(() => {});
    },
  };
}

export type OwnLink = ReturnType<typeof useLink>;
