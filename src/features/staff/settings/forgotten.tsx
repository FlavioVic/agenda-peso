"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import { security, settings } from "@/content/settings";
import { system } from "@/content/system";
import { sayRefusal, useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Done } from "@/features/staff/visit/done";
import { Button, focusFirstProblem, TextField } from "@/features/ui";
import { RecoveryCodes } from "./recovery-codes";
import styles from "./settings.module.css";

const words = security.forgotten;

interface ForgottenProps {
  left: number;
  hasTotp: boolean;
  onCreate: (left: number) => void;
}

/** Os códigos que trocam a senha esquecida. Fazer outros pede a senha: a sessão pode estar aberta na recepção. */
export function Forgotten({ left, hasTotp, onCreate }: ForgottenProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [isAsking, setAsking] = useState(false);
  const [password, setPassword] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [isDone, setDone] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (problem) focusFirstProblem();
  }, [problem]);
  useEffect(() => {
    if (isAsking) form.current?.querySelector<HTMLElement>("input:not([hidden])")?.focus();
  }, [isAsking]);

  const close = () => {
    setAsking(false);
    setPassword("");
    setProblem(null);
  };
  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!password) return;
    void run(async () => {
      const result = await gateway.createRecoveryCodes(password);
      if (!result.ok) return setProblem(sayRefusal(words.errors, result));
      close();
      setCodes(result.value.recoveryCodes);
      onCreate(result.value.recoveryCodes.length);
    });
  };
  const finish = () => {
    setCodes(null);
    setDone(true);
  };

  return (
    <div className={styles.topic}>
      <h3 className={styles.name}>{words.heading}</h3>
      {codes ? (
        <RecoveryCodes codes={codes} why={words.why} onDone={finish} />
      ) : (
        <>
          {isDone ? (
            <Done>{words.done}</Done>
          ) : (
            <p className={styles.soft}>{hasTotp ? words.withApp : left > 0 ? words.some(left) : words.none}</p>
          )}
          {!hasTotp && !isAsking && (
            <Button
              look="quiet"
              onClick={() => {
                setDone(false);
                setAsking(true);
              }}
            >
              {left > 0 ? words.createAgain : words.create}
            </Button>
          )}
          {isAsking && (
            <form ref={form} className={styles.form} onSubmit={create}>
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
                <Button look="quiet" type="submit" disabled={!password} waiting={isWorking ? system.working : null}>
                  {words.askPassword}
                </Button>
                <Button look="text" onClick={close}>
                  {settings.keep}
                </Button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
