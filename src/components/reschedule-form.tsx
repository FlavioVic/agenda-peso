"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Availability } from "@/domain/scheduling/availability";
import { formatShortDay, formatTime } from "@/domain/scheduling/time";
import { type ChosenSlot, SlotPicker } from "./slot-picker";
import { useSubmit } from "./use-submit";

interface Props {
  available: Availability;
  backHref: string;
  /** Redireciona quando dá certo; devolve a mensagem quando não dá. */
  action: (slot: { day: string; start: number }) => Promise<string>;
}

export function RescheduleForm({ available, backHref, action }: Props) {
  const router = useRouter();
  const [slot, setSlot] = useState<ChosenSlot | null>(null);
  const [message, setMessage] = useState("");
  const { pending, failure, submit: send } = useSubmit();
  const start = slot?.start ?? null;

  function submit() {
    if (!slot || start === null) return;
    send(async () => {
      setMessage(await action({ day: slot.day, start }));
      setSlot({ day: slot.day, start: null });
      router.refresh();
    });
  }

  return (
    <>
      {(failure || message) && (
        <p className="error" role="alert">
          {failure || message}
        </p>
      )}
      <SlotPicker available={available} value={slot} onChange={setSlot} />
      <div className="row">
        <Link className="button quiet" href={backHref}>
          Voltar
        </Link>
        <button type="button" className="primary" disabled={start === null || pending} onClick={submit}>
          {slot && start !== null ? `Mudar para ${formatShortDay(slot.day)}, ${formatTime(start)}` : "Confirmar mudança"}
        </button>
      </div>
    </>
  );
}
