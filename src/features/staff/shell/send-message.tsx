"use client";

import { useEffect, useRef, useState } from "react";
import type { PreparedNotice } from "@/application/contracts";
import { messageActions, messageErrors, notices as words } from "@/content/notices";
import { system } from "@/content/system";
import { WhatsAppIcon } from "@/design";
import { TIME } from "@/design/tokens";
import type { PatientNoticeKind } from "@/domain/notices/types";
import { useGateway } from "@/features/shell";
import { Button, ButtonLink } from "@/features/ui";
import styles from "./send-message.module.css";
import { useAction } from "./use-action";

interface SendMessageProps {
  appointmentId: string;
  kind: PatientNoticeKind;
  /** No lugar das palavras de sempre: "Pedir as respostas". */
  label?: string | undefined;
  look?: "main" | "quiet" | "text";
  wide?: boolean;
  /**
   * O que precisa acontecer antes de a mensagem existir: derrubar os links antigos, por exemplo. `false` desiste dela, e
   * quem chamou diz por quê.
   */
  before?: (() => Promise<boolean | void>) | undefined;
  /** Disse que mandou: a contagem de avisos mudou. */
  onSent?: () => void;
}

type Step = { name: "ready" } | { name: "asking" | "blocked"; message: PreparedNotice } | { name: "sent" };

/** A mensagem pronta, no lugar da ação. Abre o WhatsApp; quem envia é a pessoa, e só ela sabe se mandou. */
export function SendMessage({ appointmentId, kind, label, look = "quiet", wide, before, onSent }: SendMessageProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem, setProblem } = useAction();
  const [step, setStep] = useState<Step>({ name: "ready" });
  const question = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (step.name === "ready") return;
    question.current?.focus({ preventScroll: true });
    // Quem chamou pode estar fechando o que havia em cima: só depois a pergunta está no lugar dela.
    const settled = setTimeout(() => question.current?.scrollIntoView({ block: "nearest" }), TIME.textIn);
    return () => clearTimeout(settled);
  }, [step.name]);

  const open = async () => {
    // A aba nasce no próprio toque: depois da espera, o navegador já a trataria como propaganda.
    const tab = window.open("about:blank", "_blank");
    const result = await run(async () => {
      if ((await before?.()) === false) return undefined;
      return gateway.prepareMessage(appointmentId, kind);
    });
    if (!result?.ok) {
      tab?.close();
      if (result) setProblem(messageErrors[result.error]);
      return;
    }
    if (tab) {
      tab.opener = null;
      tab.location.replace(result.value.whatsappUrl);
    }
    setStep({ name: tab ? "asking" : "blocked", message: result.value });
  };

  const mark = async (message: PreparedNotice) => {
    const done = await run(async () => {
      await gateway.markNotice(message.noticeId, "sent");
      return true;
    });
    if (!done) return;
    setStep({ name: "sent" });
    onSent?.();
  };

  if (step.name === "ready") {
    return (
      <div className={styles.block}>
        <Button
          look={look}
          wide={wide}
          icon={<WhatsAppIcon size="1.25rem" />}
          waiting={isWorking ? system.working : null}
          reserve={[system.working]}
          onClick={() => void open()}
        >
          {label ?? messageActions[kind]}
        </Button>
        {problem && <p className={styles.problem}>{problem}</p>}
      </div>
    );
  }
  if (step.name === "sent") {
    return (
      <p ref={question} tabIndex={-1} role="status" className={styles.sent}>
        {words.sent}
      </p>
    );
  }
  const { message, name } = step;
  return (
    <div className={styles.block}>
      {name === "blocked" && <Blocked message={message} />}
      <div className={styles.line}>
        <p ref={question} tabIndex={-1} className={styles.question}>
          {words.didYouSend}
        </p>
        <Button look="quiet" waiting={isWorking ? words.sent : null} onClick={() => void mark(message)}>
          {words.sent}
        </Button>
        <Button look="text" onClick={() => setStep({ name: "ready" })}>
          {words.notYet}
        </Button>
      </div>
      {problem && <p className={styles.problem}>{problem}</p>}
    </div>
  );
}

function Blocked({ message }: { message: PreparedNotice }) {
  const [isCopied, setCopied] = useState(false);
  const text = useRef<HTMLParagraphElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopied(true);
    } catch {
      // Quem barrou a aba costuma barrar isto também: o texto fica marcado, pronto para copiar à mão.
      if (text.current) getSelection()?.selectAllChildren(text.current);
    }
  };
  return (
    <div>
      <p className={styles.note}>{words.blocked}</p>
      <p ref={text} className={styles.text}>
        {message.text}
      </p>
      <div className={styles.line}>
        <Button look="quiet" reserve={[words.copied]} onClick={() => void copy()}>
          {isCopied ? words.copied : words.copy}
        </Button>
        <ButtonLink look="text" href={message.whatsappUrl} target="_blank" rel="noopener noreferrer">
          {words.open}
        </ButtonLink>
      </div>
    </div>
  );
}
