"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { NoticeView, PreparedNotice } from "@/application/contracts";
import { messageErrors, notices as words } from "@/content/notices";
import { isDue } from "@/domain/notices/queue";
import { useGateway, useNavigation, whatWentWrong } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { turnOf } from "./line-up";

/** `ready`: falta abrir. `asking`: a conversa abriu, e só a pessoa sabe se mandou. */
export type Step = { name: "ready" } | { name: "asking"; blocked: PreparedNotice | null };

const UNDO_FOR = 5000;
/** O botão seguinte nasce no lugar do anterior: o segundo toque de um toque duplo não pode dizer que mandou. */
const DOUBLE_TAP = 500;

/** A fila de avisos. Nada é dado como enviado sem a pessoa dizer. */
export function useQueue(initial: NoticeView[]) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
  const [steps, setSteps] = useState<Record<string, Step>>({});
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<NoticeView | null>(null);
  /** O que ainda não foi gravado como dispensado, com o relógio de cinco segundos. */
  const waiting = useRef<{ id: string; timer: ReturnType<typeof setTimeout> } | null>(null);

  const changedAt = useRef(-Infinity);

  const open = initial.filter(({ id }) => !settled.has(id));
  const current = turnOf(open, chosenId);

  const stepOf = (notice: NoticeView): Step =>
    steps[notice.id] ?? (notice.status === "prepared" ? { name: "asking", blocked: null } : { name: "ready" });
  const move = (id: string, step: Step) => {
    changedAt.current = performance.now();
    setSteps((before) => ({ ...before, [id]: step }));
  };
  const isDoubleTap = () => performance.now() - changedAt.current < DOUBLE_TAP;

  const settle = (id: string) => {
    changedAt.current = performance.now();
    setSettled((before) => new Set(before).add(id));
    setChosenId(null);
  };
  const bringBack = useCallback((id: string) => {
    setSettled((before) => new Set([...before].filter((other) => other !== id)));
    setChosenId(id);
  }, []);

  /** Acabaram os cinco segundos, ou a pessoa seguiu em frente: agora vale. */
  const commit = useCallback(async () => {
    const pending = waiting.current;
    if (!pending) return;
    waiting.current = null;
    clearTimeout(pending.timer);
    setDismissed(null);
    try {
      await gateway.markNotice(pending.id, "dismissed");
      navigation.refresh();
    } catch (error) {
      bringBack(pending.id);
      setProblem(whatWentWrong(error));
    }
  }, [gateway, navigation, bringBack, setProblem]);

  // Sair da tela também é seguir em frente. Se o pedido se perder, o aviso só volta para a fila.
  const leave = useRef(commit);
  useEffect(() => {
    leave.current = commit;
  }, [commit]);
  useEffect(() => () => void leave.current(), []);

  const send = async (notice: NoticeView) => {
    if (isDoubleTap()) return;
    setMessage(null);
    // A aba nasce no próprio toque: depois da espera, o navegador já a trataria como propaganda.
    const tab = window.open("about:blank", "_blank");
    const result = await run(() => gateway.prepareMessage(notice.appointment.id, notice.kind));
    if (!result?.ok) {
      tab?.close();
      if (!result) return;
      settle(notice.id);
      setMessage(result.error === "stale" ? words.stale : messageErrors.not_found);
      return navigation.refresh();
    }
    if (tab) {
      tab.opener = null;
      tab.location.replace(result.value.whatsappUrl);
    }
    move(notice.id, { name: "asking", blocked: tab ? null : result.value });
    setChosenId(notice.id);
  };

  const markSent = async (notice: NoticeView) => {
    if (isDoubleTap()) return;
    const done = await run(async () => {
      await gateway.markNotice(notice.id, "sent");
      return true;
    });
    if (!done) return;
    settle(notice.id);
    navigation.refresh();
  };

  const dismiss = (notice: NoticeView) => {
    void commit();
    setMessage(null);
    setProblem(null);
    settle(notice.id);
    setDismissed(notice);
    waiting.current = { id: notice.id, timer: setTimeout(() => void leave.current(), UNDO_FOR) };
  };

  const undo = () => {
    if (!waiting.current) return;
    clearTimeout(waiting.current.timer);
    bringBack(waiting.current.id);
    waiting.current = null;
    setDismissed(null);
  };

  return {
    open,
    current,
    /** O mesmo número do menu, que só desconta depois de gravar: os dois mudam juntos. */
    amount: initial.filter(isDue).length,
    /** Quantos já saíram da fila aqui: muda, e o foco vai para o próximo. */
    settled: settled.size,
    stepOf,
    isWorking,
    problem,
    message,
    dismissed,
    choose: (notice: NoticeView) => {
      setProblem(null);
      setChosenId(notice.id);
    },
    send: (notice: NoticeView) => void send(notice),
    markSent: (notice: NoticeView) => void markSent(notice),
    notYet: (notice: NoticeView) => move(notice.id, { name: "ready" }),
    dismiss,
    undo,
  };
}

export type Queue = ReturnType<typeof useQueue>;
