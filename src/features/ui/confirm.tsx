"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { TIME } from "@/design/tokens";
import { Button } from "./button";
import styles from "./confirm.module.css";
import { Problem } from "./problem";
import { tie } from "./tie";
import { Unfold } from "./unfold";

interface ConfirmProps {
  /** O botão que abre: "Cancelar". */
  open: string;
  question: string;
  /** O que mais a pessoa precisa saber antes de decidir. */
  detail?: ReactNode;
  /** O que vai acontecer, por extenso: "Cancelar a consulta". Nunca "Sim". */
  confirm: string;
  keep: string;
  /** "Cancelando". Com texto aqui, nenhum dos dois botões aceita toque. */
  waiting?: string | null | undefined;
  problem?: string | null | undefined;
  look?: "quiet" | "text";
  isOff?: boolean;
  onConfirm: () => void;
}

/** Pergunta no lugar do botão, sem janela por cima. Esc e o segundo botão desistem, e o foco volta para onde estava. */
export function Confirm(props: ConfirmProps) {
  const { open, question, detail, confirm, keep, waiting, problem, look = "quiet", isOff = false, onConfirm } = props;
  const [isAsking, setAsking] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const wasAsking = useRef(false);

  useEffect(() => {
    const isClosing = !isAsking && wasAsking.current;
    wasAsking.current = isAsking;
    if (isClosing) opener.current?.focus();
    if (!isAsking) return;
    panel.current?.focus({ preventScroll: true });
    // Só depois de abrir ela tem altura para saber se coube na tela.
    const opened = setTimeout(() => panel.current?.scrollIntoView({ block: "nearest" }), TIME.textIn);
    return () => clearTimeout(opened);
  }, [isAsking]);

  const giveUp = () => !waiting && setAsking(false);
  return (
    <div>
      <div className={styles.opener} hidden={isAsking}>
        <Button
          ref={opener}
          look={look}
          disabled={isOff}
          aria-expanded={isAsking}
          aria-controls={id}
          onClick={() => setAsking(true)}
        >
          {open}
        </Button>
      </div>
      <Unfold isOpen={isAsking}>
        <div
          ref={panel}
          id={id}
          className={styles.panel}
          role="group"
          tabIndex={-1}
          aria-labelledby={`${id}-question`}
          aria-describedby={problem ? `${id}-problem` : undefined}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            event.stopPropagation();
            giveUp();
          }}
        >
          <p id={`${id}-question`} className={styles.question}>
            {tie(question)}
          </p>
          {detail && <div className={styles.detail}>{detail}</div>}
          <Problem id={`${id}-problem`}>{problem}</Problem>
          <div className={styles.answers}>
            <Button look="quiet" danger waiting={waiting} reserve={[confirm]} onClick={onConfirm}>
              {confirm}
            </Button>
            <Button look="text" disabled={Boolean(waiting)} onClick={giveUp}>
              {keep}
            </Button>
          </div>
        </div>
      </Unfold>
    </div>
  );
}
