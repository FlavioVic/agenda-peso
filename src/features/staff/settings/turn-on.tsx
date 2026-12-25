"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import type { TotpSetup } from "@/application/contracts";
import { security, settings } from "@/content/settings";
import { system } from "@/content/system";
import { sayRefusal, useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, DigitsField, focusFirstProblem, TextField } from "@/features/ui";
import { QrCode } from "@/features/ui/qr-code";
import styles from "./settings.module.css";

const words = security.totp;
export const CODE_LENGTH = 6;

/** A senha primeiro, para sessão esquecida aberta não trocar a fechadura; depois o QR e a prova de que ele ficou certo. */
export function TurnOn({ onDone }: { onDone: (recoveryCodes: string[]) => void }) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [step, setStep] = useState<"closed" | "password" | "scan">("closed");
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const how = useRef<HTMLParagraphElement>(null);
  const waiting = isWorking ? system.working : null;

  useEffect(() => {
    if (problem) focusFirstProblem();
  }, [problem]);

  useEffect(() => {
    if (step === "password") form.current?.querySelector<HTMLElement>("input:not([hidden])")?.focus();
    // No QR, e não no campo: no celular o teclado subiria por cima do que é para ler.
    if (step === "scan") how.current?.focus();
  }, [step]);

  const close = () => {
    setWasOpen(true);
    setStep("closed");
    setSetup(null);
    setPassword("");
    setCode("");
    setProblem(null);
  };
  const begin = (event: FormEvent) => {
    event.preventDefault();
    if (!password) return;
    void run(async () => {
      const result = await gateway.beginTotp(password);
      if (!result.ok) return setProblem(sayRefusal(words.errors.begin, result));
      setPassword("");
      setSetup(result.value);
      setStep("scan");
    });
  };
  const confirm = (event: FormEvent) => {
    event.preventDefault();
    if (code.length < CODE_LENGTH) return;
    void run(async () => {
      const result = await gateway.confirmTotp(code);
      if (result.ok) return onDone(result.value.recoveryCodes);
      setCode("");
      setProblem(sayRefusal(words.errors.confirm, result));
    });
  };
  const keep = (
    <Button look="text" onClick={close}>
      {settings.keep}
    </Button>
  );

  if (step === "closed") {
    return (
      <Button look="quiet" autoFocus={wasOpen} onClick={() => setStep("password")}>
        {words.turnOn}
      </Button>
    );
  }
  if (!setup) {
    return (
      <form ref={form} className={styles.form} onSubmit={begin}>
        {/* O gerenciador de senhas guarda um par. Aqui só existe uma conta, e o nome dela é o do produto. */}
        <input autoComplete="username" value={system.productName} readOnly tabIndex={-1} hidden />
        <TextField
          type="password"
          label={security.password.current}
          autoComplete="current-password"
          value={password}
          onChange={(typed) => {
            setPassword(typed);
            setProblem(null);
          }}
          problem={problem}
        />
        <div className={styles.links}>
          <Button look="quiet" type="submit" disabled={!password} waiting={waiting}>
            {words.askPassword}
          </Button>
          {keep}
        </div>
      </form>
    );
  }
  return (
    <form className={styles.form} onSubmit={confirm}>
      <p ref={how} tabIndex={-1} className={styles.told}>
        {words.scan}
      </p>
      <div className={styles.scan}>
        <QrCode className={styles.qr} text={setup.otpauthUrl} label={words.scan} />
        <p className={styles.soft}>
          {words.typeInstead} <code className={styles.key}>{setup.secret.replace(/(.{4})(?=.)/g, "$1 ")}</code>
        </p>
      </div>
      <DigitsField
        label={words.code}
        length={CODE_LENGTH}
        isOneTime
        value={code}
        onChange={(digits) => {
          setCode(digits);
          // O campo se esvazia depois do erro: a frase fica até a pessoa escrever de novo.
          if (digits) setProblem(null);
        }}
        problem={problem}
      />
      <div className={styles.links}>
        <Button look="quiet" type="submit" disabled={code.length < CODE_LENGTH} waiting={waiting}>
          {words.confirm}
        </Button>
        {keep}
      </div>
    </form>
  );
}
