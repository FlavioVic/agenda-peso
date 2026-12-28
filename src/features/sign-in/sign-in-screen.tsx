"use client";

import { useEffect, useState } from "react";
import type { ScreenProps } from "@/application/contracts";
import { signIn as words } from "@/content/sign-in";
import { system } from "@/content/system";
import { staffShell } from "@/content/today";
import { welcome } from "@/content/welcome";
import { slotAt } from "@/domain/scheduling/time";
import { paths, useNavigation, useNow } from "@/features/shell";
import { Stage } from "@/features/stage";
import { Button, ButtonLink, DigitsField, focusFirstProblem, Screen, Stack, Switch, TextField } from "@/features/ui";
import { destinationIn, wasSentHere } from "./destination";
import styles from "./sign-in.module.css";
import { useSignIn } from "./use-sign-in";

const CODE_LENGTH = 6;
/** O tempo de a janela abrir. Menos que isso a luz é cortada no meio; mais, vira espera. */
const WINDOW_OPENS = 700;

export function SignInScreen(_: ScreenProps<"SignInScreen">) {
  const entry = useSignIn();
  const navigation = useNavigation();
  const table = { scene: "booking", minutes: slotAt(useNow()).start } as const;
  const { step, code, password, problem, locked, isSending, isIn } = entry;

  // A tela que recebeu a senha é a mesma que abre a janela: o endereço de destino não muda no meio.
  const [destination] = useState(() => destinationIn(navigation.path));
  const [isReturning] = useState(() => wasSentHere(navigation.path));
  useEffect(() => {
    if (!isIn) return;
    const enter = setTimeout(() => navigation.replace(destination), WINDOW_OPENS);
    return () => clearTimeout(enter);
  }, [isIn, navigation, destination]);

  useEffect(() => {
    if (problem) focusFirstProblem();
  }, [problem]);

  const isCode = step !== "password";
  const isReady =
    step === "password" ? password !== "" : step === "app-code" ? code.length === CODE_LENGTH : code !== "";
  return (
    // Fresta de manhã cedo. Entrou, a janela abre inteira sobre a mesa do dia, na luz de agora.
    <Stage state={isIn ? table : { scene: "sign-in", minutes: 420 }} next={table}>
      <Screen
        id={isCode ? "sign-in-code" : "sign-in"}
        hasField
        exit={
          <ButtonLink look="text" to={paths.home}>
            {welcome.home}
          </ButtonLink>
        }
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
        {isCode ? <CodeFields {...entry} step={step} /> : <PasswordFields {...entry} />}
      </Screen>
    </Stage>
  );
}

type Entry = ReturnType<typeof useSignIn>;

function PasswordFields({ password, setPassword, problem, isOwn, setOwn }: Entry) {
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
      {problem === words.errors.wrong && <p className={styles.forgot}>{words.forgot}</p>}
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
