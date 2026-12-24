"use client";

import { useState } from "react";
import type { Instant } from "@/application/contracts";
import { signIn as words } from "@/content/sign-in";
import { system } from "@/content/system";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway, useNow } from "@/features/shell";

export type Step = "password" | "app-code" | "recovery-code";

interface Refused {
  /** Embaixo do campo. */
  problem?: string;
  /** Travou até esta hora. Nulo quando ninguém sabe dizer. */
  lockedUntil?: Instant | null;
}

const MINUTE = 60_000;
/** Para cima: dizer 10h45 quando a trava solta 10h45min30 faria a pessoa tentar à toa. */
const minuteAfter = (instant: Instant) =>
  slotAt(new Date(Math.ceil(Date.parse(instant) / MINUTE) * MINUTE).toISOString()).start;

const WRONG: Record<Step, string> = {
  password: words.errors.wrong,
  "app-code": words.errors.wrongCode,
  "recovery-code": words.errors.wrongRecovery,
};

/** Senha, depois código quando a conta pede. A senha digitada fica só na memória desta tela, até entrar. */
export function useSignIn() {
  const gateway = useGateway("staff");
  const now = useNow();
  const [step, setStep] = useState<Step>("password");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [isOwn, setOwn] = useState(false);
  const [refused, setRefused] = useState<Refused>({});
  const [isSending, setSending] = useState(false);
  const [isIn, setIn] = useState(false);

  const { lockedUntil } = refused;
  const isLocked = lockedUntil ? now < lockedUntil : lockedUntil === null;
  const locked = isLocked ? words.errors.locked(lockedUntil ? minuteAfter(lockedUntil) : null) : null;

  const goTo = (next: Step) => {
    setStep(next);
    setCode("");
    setRefused({});
  };

  const submit = async () => {
    if (isSending || isIn || isLocked) return;
    setSending(true);
    setRefused({});
    try {
      const result = await gateway.signIn({ password, trustDevice: isOwn, ...(step !== "password" && { code }) });
      if (!result.ok) {
        setRefused(result.error === "locked" ? { lockedUntil: result.retryAt ?? null } : { problem: WRONG[step] });
        if (step !== "password") setCode("");
      } else if (result.value === "needs_code") goTo("app-code");
      else setIn(true);
    } catch {
      setRefused({ problem: navigator.onLine ? system.unexpected : system.offline });
    } finally {
      setSending(false);
    }
  };

  return {
    ...{ step, goTo, password, setPassword, code, setCode, isOwn, setOwn, submit },
    ...{ problem: refused.problem ?? null, locked, isSending, isIn },
  };
}
