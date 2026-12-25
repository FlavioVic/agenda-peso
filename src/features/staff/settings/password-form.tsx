"use client";

import { type FormEvent, useEffect, useState } from "react";
import { security } from "@/content/settings";
import { system } from "@/content/system";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway } from "@/features/shell";
import { useAction } from "@/features/staff/shell";
import { Done } from "@/features/staff/visit/done";
import { Button, focusFirstProblem, TextField } from "@/features/ui";
import { SettingLine } from "./setting-line";
import styles from "./settings.module.css";

const words = security.password;

export function PasswordForm({ onChange }: { onChange: () => void }) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [isOpen, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [refused, setRefused] = useState<"wrong" | "weak" | null>(null);
  const [isDone, setDone] = useState(false);

  useEffect(() => {
    if (refused) focusFirstProblem();
  }, [refused]);

  const close = () => {
    setOpen(false);
    setCurrent("");
    setNext("");
    setRefused(null);
    setProblem(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!current || !next) return;
    setRefused(null);
    void run(async () => {
      const result = await gateway.changePassword({ current, next });
      if (result.ok) {
        close();
        setDone(true);
        onChange();
      } else if (result.error === "locked") {
        setProblem(words.errors.locked(result.retryAt ? slotAt(result.retryAt).start : null));
      } else {
        setRefused(result.error);
      }
    });
  };

  const type = (set: (value: string) => void) => (value: string) => {
    set(value);
    setRefused(null);
    setProblem(null);
  };

  return (
    <>
      <SettingLine
        label={words.open}
        isOpen={isOpen}
        onToggle={() => {
          setDone(false);
          if (isOpen) close();
          else setOpen(true);
        }}
      >
        <form className={styles.form} onSubmit={submit}>
          {/* O gerenciador de senhas guarda um par. Aqui só existe uma conta, e o nome dela é o do produto. */}
          <input autoComplete="username" value={system.productName} readOnly tabIndex={-1} hidden />
          <TextField
            type="password"
            label={words.current}
            autoComplete="current-password"
            value={current}
            onChange={type(setCurrent)}
            problem={refused === "wrong" ? words.errors.wrong : null}
          />
          <TextField
            type="password"
            label={words.next}
            hint={words.nextHint}
            autoComplete="new-password"
            value={next}
            onChange={type(setNext)}
            problem={refused === "weak" ? words.errors.weak : null}
          />
          {problem && (
            <p role="status" className={styles.problem}>
              {problem}
            </p>
          )}
          <Button look="quiet" type="submit" disabled={!current || !next} waiting={isWorking ? system.working : null}>
            {words.submit}
          </Button>
        </form>
      </SettingLine>
      {isDone && <Done>{words.done}</Done>}
    </>
  );
}
