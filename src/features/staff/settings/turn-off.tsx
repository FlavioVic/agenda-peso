"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { security, settings } from "@/content/settings";
import { signIn } from "@/content/sign-in";
import { system } from "@/content/system";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, DigitsField, focusFirstProblem, TextField } from "@/features/ui";
import styles from "./settings.module.css";
import { CODE_LENGTH } from "./turn-on";

const words = security.totp;

/** Desligar também pede o código. Quem perdeu o celular usa um dos que guardou. */
export function TurnOff({ onDone }: { onDone: () => void }) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [isOpen, setOpen] = useState(false);
  const [isRecovery, setRecovery] = useState(false);
  const [code, setCode] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const isReady = isRecovery ? code.trim() !== "" : code.length === CODE_LENGTH;

  useEffect(() => {
    if (problem) focusFirstProblem();
  }, [problem]);

  useEffect(() => {
    if (isOpen) form.current?.querySelector("input")?.focus();
  }, [isOpen, isRecovery]);

  const type = (value: string) => {
    setCode(value);
    // O campo se esvazia depois do erro: a frase fica até a pessoa escrever de novo.
    if (value) setProblem(null);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!isReady) return;
    void run(async () => {
      const result = await gateway.disableTotp(code);
      if (result.ok) return onDone();
      setCode("");
      // O contrato só tem "errado". Com hora de voltar junto, é porque foram tentativas demais.
      setProblem(
        result.retryAt
          ? security.password.errors.locked(slotAt(result.retryAt).start)
          : isRecovery
            ? signIn.errors.wrongRecovery
            : words.errors.disable.wrong,
      );
    });
  };

  if (!isOpen) {
    return (
      <Button look="quiet" autoFocus={wasOpen} onClick={() => setOpen(true)}>
        {words.turnOff}
      </Button>
    );
  }
  return (
    <form ref={form} className={styles.form} onSubmit={submit}>
      {isRecovery ? (
        <TextField
          label={signIn.code.recovery}
          hint={signIn.code.recoveryHint}
          autoComplete="off"
          spellCheck={false}
          value={code}
          onChange={type}
          problem={problem}
        />
      ) : (
        <DigitsField label={words.code} length={CODE_LENGTH} isOneTime value={code} onChange={type} problem={problem} />
      )}
      <Button
        look="text"
        onClick={() => {
          setRecovery(!isRecovery);
          setCode("");
          setProblem(null);
        }}
      >
        {isRecovery ? signIn.code.useApp : signIn.code.useRecovery}
      </Button>
      <div className={styles.links}>
        <Button look="quiet" danger type="submit" disabled={!isReady} waiting={isWorking ? system.working : null}>
          {words.turnOff}
        </Button>
        <Button
          look="text"
          onClick={() => {
            setWasOpen(true);
            setOpen(false);
            setCode("");
            setProblem(null);
          }}
        >
          {settings.keep}
        </Button>
      </div>
    </form>
  );
}
