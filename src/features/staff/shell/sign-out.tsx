"use client";

import { useEffect, useId, useRef, useState } from "react";
import { staffShell as words } from "@/content/today";
import { paths, useGateway, useNavigation } from "@/features/shell";
import { Button, Problem } from "@/features/ui";
import { forgetNotes, hasNotes, SAVE_NOW } from "./own-device";
import { PlaceButton } from "./place";
import styles from "./sign-out.module.css";
import { useAction } from "./use-action";

const TRIES = 12;
const pause = () => new Promise((done) => setTimeout(done, 200));

/** Pede à anotação aberta que se salve e espera um pouco. */
async function areNotesSafe() {
  window.dispatchEvent(new Event(SAVE_NOW));
  for (let tries = 0; hasNotes(); tries += 1) {
    if (tries === TRIES || !navigator.onLine) return false;
    await pause();
  }
  return true;
}

/** Sair apaga do aparelho o que foi escrito: por isso só depois que o servidor confirmou, ou que a pessoa quis perder. */
export function SignOut() {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const { run, isWorking, problem, setProblem } = useAction();
  const [isAsking, setAsking] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const isShown = isAsking || problem !== null;
  useEffect(() => {
    if (isShown) panel.current?.focus();
  }, [isShown]);

  const leave = (losesNotes: boolean) =>
    run(async () => {
      if (!losesNotes && !(await areNotesSafe())) return setAsking(true);
      await gateway.signOut();
      forgetNotes();
      navigation.replace(paths.signIn);
    });
  const stay = () => {
    setAsking(false);
    setProblem(null);
  };

  return (
    <>
      <PlaceButton onClick={() => void leave(false)}>{isWorking ? words.signingOut : words.signOut}</PlaceButton>
      {isShown && (
        <div
          ref={panel}
          role="group"
          tabIndex={-1}
          aria-label={words.signOut}
          className={styles.panel}
          onKeyDown={(event) => event.key === "Escape" && stay()}
        >
          {isAsking && <p>{words.unsavedNote.question}</p>}
          <Problem id={id}>{problem}</Problem>
          <div className={styles.answers}>
            {isAsking && (
              <Button
                look="quiet"
                danger
                waiting={isWorking ? words.signingOut : null}
                onClick={() => void leave(true)}
              >
                {words.unsavedNote.confirm}
              </Button>
            )}
            <Button look="text" disabled={isWorking} onClick={stay}>
              {words.unsavedNote.keep}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
