"use client";

import { useState } from "react";
import { signIn } from "@/content/sign-in";
import { system } from "@/content/system";
import { Button, DigitsField, Stack, TextField } from "@/features/ui";
import styles from "./sign-in.module.css";
import type { useRecovery } from "./use-recovery";

const words = signIn.recover;

export function RecoveryFields({ written, write, asksApp, problems }: ReturnType<typeof useRecovery>) {
  const [isShown, setShown] = useState(false);
  const { word, name } = isShown ? signIn.hide : signIn.show;
  if (asksApp)
    return (
      <DigitsField
        label={words.app}
        length={6}
        isOneTime
        value={written.appCode}
        onChange={(appCode) => write({ appCode })}
        problem={problems.appCode ?? null}
      />
    );
  return (
    <Stack gap="tight">
      <TextField
        label={words.code}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        value={written.code}
        onChange={(code) => write({ code })}
        problem={problems.code ?? null}
      />
      {/* O gerenciador de senhas guarda um par. Aqui só existe uma conta, e o nome dela é o do produto. */}
      <input autoComplete="username" value={system.productName} readOnly tabIndex={-1} hidden />
      <TextField
        type={isShown ? "text" : "password"}
        label={words.next}
        hint={words.nextHint}
        autoComplete="new-password"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="go"
        value={written.next}
        onChange={(next) => write({ next })}
        problem={problems.next ?? null}
        aside={
          <Button look="text" aria-label={name} reserve={[signIn.hide.word]} onClick={() => setShown(!isShown)}>
            {word}
          </Button>
        }
      />
      <p className={styles.forgot}>{words.noCodes}</p>
    </Stack>
  );
}
