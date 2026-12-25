"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import type { TotpSetup } from "@/application/contracts";
import { security, settings } from "@/content/settings";
import { system } from "@/content/system";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Button, DigitsField, focusFirstProblem } from "@/features/ui";
import { QrCode } from "./qr-code";
import styles from "./settings.module.css";

const words = security.totp;
export const CODE_LENGTH = 6;

/** O QR, a chave para quem está no próprio celular e a prova de que o aplicativo ficou certo. */
export function TurnOn({ onDone }: { onDone: (recoveryCodes: string[]) => void }) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [code, setCode] = useState("");
  const [isWrong, setWrong] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  const how = useRef<HTMLParagraphElement>(null);
  const waiting = isWorking ? system.working : null;

  useEffect(() => {
    if (isWrong) focusFirstProblem();
  }, [isWrong]);

  useEffect(() => {
    // No QR, e não no campo: no celular o teclado subiria por cima do que é para ler.
    if (setup) how.current?.focus();
  }, [setup]);

  const confirm = (event: FormEvent) => {
    event.preventDefault();
    if (code.length < CODE_LENGTH) return;
    setWrong(false);
    void run(async () => {
      const result = await gateway.confirmTotp(code);
      if (result.ok) return onDone(result.value.recoveryCodes);
      setCode("");
      setWrong(true);
    });
  };

  if (!setup) {
    return (
      <>
        <Button
          look="quiet"
          autoFocus={wasOpen}
          waiting={waiting}
          onClick={() => void run(async () => setSetup(await gateway.beginTotp()))}
        >
          {words.turnOn}
        </Button>
        {problem && <p className={styles.problem}>{problem}</p>}
      </>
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
          setProblem(null);
          if (digits) setWrong(false);
        }}
        problem={isWrong ? words.errors.confirm.wrong : problem}
      />
      <div className={styles.links}>
        <Button look="quiet" type="submit" disabled={code.length < CODE_LENGTH} waiting={waiting}>
          {words.confirm}
        </Button>
        <Button
          look="text"
          onClick={() => {
            setWasOpen(true);
            setSetup(null);
            setCode("");
            setWrong(false);
          }}
        >
          {settings.keep}
        </Button>
      </div>
    </form>
  );
}
