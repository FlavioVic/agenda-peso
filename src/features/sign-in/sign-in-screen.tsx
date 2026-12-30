"use client";

import { useEffect, useState } from "react";
import type { ScreenProps } from "@/application/contracts";
import { signIn as words } from "@/content/sign-in";
import { system } from "@/content/system";
import { staffShell } from "@/content/today";
import { slotAt } from "@/domain/scheduling/time";
import { useNavigation, useNow } from "@/features/shell";
import { Stage } from "@/features/stage";
import { Button, DigitsField, focusFirstProblem, HomeLink, Screen, Stack, Switch, TextField } from "@/features/ui";
import { destinationIn, wasSentHere } from "./destination";
import { FirstAccessScreen } from "./first-access-screen";
import { RecoveryFields } from "./recovery-fields";
import styles from "./sign-in.module.css";
import { useRecovery } from "./use-recovery";
import { useSignIn } from "./use-sign-in";

const CODE_LENGTH = 6;
/** A janela começa a abrir e já se pede o painel: o resto da luz corre enquanto ele vem. */
const WINDOW_OPENS = 300;

export function SignInScreen({ initial }: ScreenProps<"SignInScreen">) {
  // Criada a senha, o servidor já redesenha esta página como a de entrar. Quem está criando fica até o fim.
  const [isFirst] = useState(initial.isFirst);
  return isFirst ? <FirstAccessScreen /> : <EntryScreen initial={initial} />;
}

function EntryScreen({ initial }: ScreenProps<"SignInScreen">) {
  const entry = useSignIn();
  const recovery = useRecovery();
  const navigation = useNavigation();
  const table = { scene: "booking", minutes: slotAt(useNow()).start } as const;
  const { step, code, password, problem, locked, isSending } = entry;
  const isIn = entry.isIn || recovery.isIn;

  // A tela que recebeu a senha é a mesma que abre a janela: o endereço de destino não muda no meio.
  const [destination] = useState(() => destinationIn(navigation.path));
  const [isReturning] = useState(() => wasSentHere(navigation.path));
  useEffect(() => {
    if (!isIn) return;
    const enter = setTimeout(() => navigation.replace(destination), WINDOW_OPENS);
    return () => clearTimeout(enter);
  }, [isIn, navigation, destination]);

  useEffect(() => {
    if (problem || Object.keys(recovery.problems).length > 0) focusFirstProblem();
  }, [problem, recovery.problems]);

  const isCode = step !== "password";
  const isReady =
    step === "password" ? password !== "" : step === "app-code" ? code.length === CODE_LENGTH : code !== "";
  // Fresta de manhã cedo. Entrou, a janela abre inteira sobre a mesa do dia, na luz de agora.
  const stage = { state: isIn ? table : ({ scene: "sign-in", minutes: 420 } as const), next: table };
  if (recovery.isOpen) {
    const { written, asksApp } = recovery;
    const canSend = asksApp ? written.appCode.length === CODE_LENGTH : written.code !== "" && written.next !== "";
    return (
      <Stage {...stage}>
        <Screen
          id={asksApp ? "recover-code" : "recover"}
          hasField
          exit={<HomeLink />}
          title={asksApp ? words.code.title : words.recover.title}
          hint={asksApp ? null : words.recover.hint}
          onSubmit={() => canSend && void recovery.submit()}
          status={recovery.locked}
          back={
            <Button look="text" onClick={recovery.close}>
              {words.recover.back}
            </Button>
          }
          action={
            <Button
              type="submit"
              wide
              disabled={!canSend || recovery.locked !== null}
              waiting={recovery.isSending || isIn ? words.recover.submitting : null}
              reserve={[words.recover.submitting]}
            >
              {words.recover.submit}
            </Button>
          }
        >
          <RecoveryFields {...recovery} />
        </Screen>
      </Stage>
    );
  }
  return (
    <Stage {...stage}>
      <Screen
        id={isCode ? "sign-in-code" : "sign-in"}
        hasField
        exit={<HomeLink />}
        title={isCode ? words.code.title : words.title}
        hint={!isCode && isReturning ? staffShell.sessionEnded : null}
        onSubmit={() => isReady && void entry.submit()}
        status={locked}
        action={
          <Button
            type="submit"
            wide
            disabled={!isReady || locked !== null}
            waiting={isSending || isIn ? words.submitting : null}
            reserve={[words.submitting]}
          >
            {words.submit}
          </Button>
        }
      >
        {isCode ? (
          <CodeFields {...entry} step={step} />
        ) : (
          <PasswordFields {...entry} isShared={initial.isShared} onForget={recovery.open} />
        )}
      </Screen>
    </Stage>
  );
}

type Entry = ReturnType<typeof useSignIn>;

interface PasswordFieldsProps extends Entry {
  isShared: boolean;
  onForget: () => void;
}

function PasswordFields({ password, setPassword, problem, isOwn, setOwn, isShared, onForget }: PasswordFieldsProps) {
  const [isShown, setShown] = useState(false);
  const { word, name } = isShown ? words.hide : words.show;
  return (
    <Stack gap="tight">
      {/* O gerenciador de senhas guarda um par. Aqui só existe uma conta, e o nome dela é o do produto. */}
      <input autoComplete="username" value={system.productName} readOnly tabIndex={-1} hidden />
      <TextField
        type={isShown ? "text" : "password"}
        label={words.password}
        autoComplete="current-password"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="go"
        value={password}
        onChange={setPassword}
        problem={problem}
        aside={
          <Button look="text" aria-label={name} reserve={[words.hide.word]} onClick={() => setShown(!isShown)}>
            {word}
          </Button>
        }
      />
      <Switch label={words.trustDevice} isOn={isOwn} onChange={setOwn} />
      {!isShared && (
        <Button look="text" onClick={onForget}>
          {words.forgot}
        </Button>
      )}
      {isShared && problem === words.errors.wrong && <p className={styles.forgot}>{words.forgotShared}</p>}
    </Stack>
  );
}

function CodeFields({ step, goTo, code, setCode, problem }: Entry) {
  const isApp = step === "app-code";
  return (
    <Stack gap="tight">
      {isApp ? (
        <DigitsField
          key="app"
          label={words.code.label}
          length={CODE_LENGTH}
          isOneTime
          value={code}
          onChange={setCode}
          problem={problem}
        />
      ) : (
        <TextField
          key="recovery"
          label={words.code.recovery}
          hint={words.code.recoveryHint}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          value={code}
          onChange={setCode}
          problem={problem}
        />
      )}
      <Button look="text" onClick={() => goTo(isApp ? "recovery-code" : "app-code")}>
        {isApp ? words.code.useRecovery : words.code.useApp}
      </Button>
    </Stack>
  );
}
