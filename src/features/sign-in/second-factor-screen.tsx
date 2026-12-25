"use client";

import { useEffect, useState } from "react";
import type { TotpSetup } from "@/application/contracts";
import { security } from "@/content/settings";
import { staffShell } from "@/content/today";
import { system } from "@/content/system";
import { paths, sayRefusal, useGateway, useNavigation, whatWentWrong } from "@/features/shell";
import { Stage } from "@/features/stage";
import { Button, DigitsField, focusFirstProblem, Screen, Stack, TextField } from "@/features/ui";
import { copy } from "@/features/ui/copy";
import { QrCode } from "@/features/ui/qr-code";
import styles from "./second-factor.module.css";

const words = security.totp;

/** Quando a instalação exige o código e ele ainda não foi ligado: a única coisa que o painel deixa fazer é ligar. */
export function SecondFactorScreen({ onDone }: { onDone: () => void }) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const [setup, setSetup] = useState<TotpSetup | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [isWorking, setWorking] = useState(false);

  useEffect(() => {
    if (problem) focusFirstProblem();
  }, [problem]);

  const run = async (work: () => Promise<void>) => {
    if (isWorking) return;
    setWorking(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(whatWentWrong(error));
    } finally {
      setWorking(false);
    }
  };
  const begin = () =>
    run(async () => {
      const result = await gateway.beginTotp(password);
      if (!result.ok) return setProblem(sayRefusal(words.errors.begin, result));
      setPassword("");
      setSetup(result.value);
    });
  const confirm = () =>
    run(async () => {
      const result = await gateway.confirmTotp(typed);
      if (result.ok) return setCodes(result.value.recoveryCodes);
      setTyped("");
      setProblem(sayRefusal(words.errors.confirm, result));
    });
  const leave = () =>
    run(async () => {
      await gateway.signOut();
      navigation.replace(paths.signIn);
    });

  const waiting = isWorking ? system.working : null;
  const signOut = (
    <Button look="text" onClick={() => void leave()}>
      {staffShell.signOut}
    </Button>
  );
  const table = { scene: "sign-in", minutes: 420 } as const;

  if (codes) return <RecoveryCodes codes={codes} onDone={onDone} />;
  if (!setup) {
    return (
      <Stage state={table}>
        <Screen
          id="second-factor"
          hasField
          title={words.heading}
          hint={words.off}
          onSubmit={() => password && void begin()}
          leave={signOut}
          action={
            <Button type="submit" disabled={!password} waiting={waiting}>
              {words.turnOn}
            </Button>
          }
        >
          {/* O gerenciador de senhas guarda um par. Aqui só existe uma conta, e o nome dela é o do produto. */}
          <input autoComplete="username" value={system.productName} readOnly tabIndex={-1} hidden />
          <TextField
            type="password"
            label={security.password.current}
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            problem={problem}
          />
        </Screen>
      </Stage>
    );
  }
  return (
    <Stage state={table}>
      <Screen
        id="second-factor-scan"
        hasField
        title={words.heading}
        hint={words.scan}
        onSubmit={() => typed.length === 6 && void confirm()}
        leave={signOut}
        action={
          <Button type="submit" disabled={typed.length < 6} waiting={waiting}>
            {words.confirm}
          </Button>
        }
      >
        <Stack gap="tight">
          <QrCode className={styles.qr} text={setup.otpauthUrl} label={words.scan} />
          <p className={styles.key}>
            {words.typeInstead} <code>{setup.secret.replace(/(.{4})(?=.)/g, "$1 ")}</code>
          </p>
          <DigitsField label={words.code} length={6} isOneTime value={typed} onChange={setTyped} problem={problem} />
        </Stack>
      </Screen>
    </Stage>
  );
}

function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { recovery } = words;
  const [status, setStatus] = useState<string | null>(null);
  return (
    <Stage state={{ scene: "sign-in", minutes: 420 }}>
      <Screen
        id="recovery-codes"
        title={recovery.title}
        hint={`${recovery.hint} ${recovery.why}`}
        status={status}
        leave={
          <>
            <Button
              look="text"
              onClick={async () => setStatus((await copy(codes.join("\n"))) ? recovery.copied : system.copyByHand)}
            >
              {recovery.copy}
            </Button>
            <Button look="text" onClick={() => window.print()}>
              {recovery.print}
            </Button>
          </>
        }
        action={<Button onClick={onDone}>{recovery.finish}</Button>}
      >
        <ul className={styles.codes}>
          {codes.map((code) => (
            <li key={code}>{`${code.slice(0, 5)} ${code.slice(5)}`}</li>
          ))}
        </ul>
      </Screen>
    </Stage>
  );
}
