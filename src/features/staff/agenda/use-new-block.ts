"use client";

import { useEffect, useState } from "react";
import type { BlockInput, DayAgenda, Slot, StaffAppointment } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { partsOf } from "@/features/ui/date-parts";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { type BlockDraft, isBackwards, readBlock } from "./block-draft";
import type { Sketch } from "./sketch";

const PAUSE = 200;
const NOBODY: StaffAppointment[] = [];

/** Quem o período pega, conferido enquanto ele é escrito. Nada é gravado. */
export function useReached(block: BlockInput | null, turn: unknown = null) {
  const gateway = useGateway("staff");
  const key = block && JSON.stringify([block.fromDay, block.toDay, block.start, block.end]);
  const [answer, setAnswer] = useState<{ key: string | null; reached: StaffAppointment[] }>({ key: null, reached: [] });
  useEffect(() => {
    if (!key) return;
    let isCurrent = true;
    const [fromDay, toDay, start, end] = JSON.parse(key) as [string, string, number, number];
    const ask = async () => {
      const input = { fromDay, toDay, start, end, reason: "", keepAppointments: true };
      const reached = await gateway.previewBlock(input).catch(() => null);
      if (isCurrent && reached) setAnswer({ key, reached });
    };
    const timer = setTimeout(() => void ask(), PAUSE);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [gateway, key, turn]);
  const isKnown = answer.key === key;
  return { reached: isKnown ? answer.reached : NOBODY, isKnown };
}

interface NewBlockOptions {
  isOpen: boolean;
  now: Slot;
  today: DayAgenda | undefined;
  onMade: (id: string, block: BlockInput) => void;
}

/** O bloqueio que se está escrevendo, com a lista de quem ele pega antes de gravar. */
export function useNewBlock({ isOpen, now, today, onMade }: NewBlockOptions) {
  const gateway = useGateway("staff");
  const action = useAction();
  const blank = (): BlockDraft => ({
    quick: null,
    from: partsOf(now.day),
    to: partsOf(now.day),
    isWholeDay: true,
    start: null,
    end: null,
    reason: "",
  });
  const [draft, setDraft] = useState(blank);
  /** Uma por bloqueio aberto: se a resposta se perder, o segundo toque não fecha a agenda duas vezes. */
  const [attempt, setAttempt] = useState(() => crypto.randomUUID());
  const [conflicts, setConflicts] = useState(0);
  const block = isOpen ? readBlock(draft, now, today) : null;
  const { reached, isKnown } = useReached(block, conflicts);

  const write = (change: Partial<BlockDraft>) => {
    setDraft((before) => ({ ...before, ...change }));
    action.setProblem(null);
  };

  const save = () =>
    action.run(async () => {
      if (!block) return;
      // Só diz "pode ficar" quem já viu a lista.
      const keepAppointments = isKnown && reached.length > 0;
      const result = await gateway.createBlock({ ...block, keepAppointments, idempotencyKey: attempt });
      if (result.ok) return onMade(result.value.id, block);
      action.setProblem(agenda.block.errors[result.error]);
      if (result.error === "conflicts") setConflicts((count) => count + 1);
    });

  const sketch: Sketch | null = block && { type: "block", ...block };
  const wrong = isBackwards(draft) ? agenda.block.errors.invalid_period : null;
  const reset = () => {
    setDraft(blank());
    setAttempt(crypto.randomUUID());
  };
  return { ...action, draft, block, reached, isKnown, wrong, sketch, write, save, reset };
}

export type NewBlockForm = ReturnType<typeof useNewBlock>;
