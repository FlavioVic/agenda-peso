"use client";

import { useState } from "react";
import type { Instant } from "@/application/contracts";
import { signIn } from "@/content/sign-in";
import { minuteAfter, useGateway, useNow, whatWentWrong } from "@/features/shell";

const words = signIn.recover;

export interface Written {
  /** Código do papel. */
  code: string;
  next: string;
  appCode: string;
}
const NOTHING: NonNullable<Refused["problems"]> = {};
const EMPTY: Written = { code: "", next: "", appCode: "" };

interface Refused {
  problems?: Partial<Record<keyof Written, string>>;
  /** Travou até esta hora. Nulo quando ninguém sabe dizer. */
  lockedUntil?: Instant | null;
}

/** Senha esquecida: código do papel e senha nova e, na conta com segundo fator, também o código do aplicativo. */
export function useRecovery() {
  const gateway = useGateway("staff");
  const now = useNow();
  const [isOpen, setOpen] = useState(false);
  const [written, setWritten] = useState(EMPTY);
  const [asksApp, setAsksApp] = useState(false);
  const [refused, setRefused] = useState<Refused>({});
  const [isSending, setSending] = useState(false);
  const [isIn, setIn] = useState(false);

  const { lockedUntil } = refused;
  const isLocked = lockedUntil ? now < lockedUntil : lockedUntil === null;

  const toggle = (open: boolean) => {
    setOpen(open);
    setAsksApp(false);
    setWritten(EMPTY);
    setRefused({});
  };
  const write = (change: Partial<Written>) => {
    setWritten((before) => ({ ...before, ...change }));
    if (!isLocked) setRefused({});
  };

  const submit = async () => {
    if (isSending || isIn || isLocked) return;
    setSending(true);
    setRefused({});
    try {
      const { appCode, ...paper } = written;
      const result = await gateway.recoverPassword({ ...paper, ...(asksApp && { appCode }) });
      if (result.ok) {
        if (result.value === "needs_code") setAsksApp(true);
        else setIn(true);
      } else if (result.error === "locked") setRefused({ lockedUntil: result.retryAt ?? null });
      else if (result.error === "weak") setRefused({ problems: { next: words.errors.weak } });
      else if (result.fieldId === "appCode") setRefused({ problems: { appCode: words.errors.wrongApp } });
      else {
        setAsksApp(false);
        setRefused({ problems: { code: words.errors.wrong } });
      }
    } catch (error) {
      setRefused({ problems: { [asksApp ? "appCode" : "code"]: whatWentWrong(error) } });
    } finally {
      setSending(false);
    }
  };

  return {
    ...{ isOpen, open: () => toggle(true), close: () => toggle(false), written, write, asksApp, submit },
    problems: refused.problems ?? NOTHING,
    locked: isLocked ? words.errors.locked(minuteAfter(lockedUntil)) : null,
    ...{ isSending, isIn },
  };
}
