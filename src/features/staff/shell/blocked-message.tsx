"use client";

import { useRef, useState } from "react";
import type { PreparedMessage } from "@/application/contracts";
import { notices as words } from "@/content/notices";
import { system } from "@/content/system";
import { Button, ButtonLink } from "@/features/ui";
import { copy } from "@/features/ui/copy";
import styles from "./blocked-message.module.css";

/** O navegador não abriu a aba: a mensagem inteira fica aqui, para copiar e colar na conversa. */
export function BlockedMessage({ message }: { message: PreparedMessage }) {
  const [copied, setCopied] = useState<"copied" | "by_hand" | null>(null);
  const text = useRef<HTMLParagraphElement>(null);
  const take = async () => {
    const isCopied = await copy(message.text);
    setCopied(isCopied ? "copied" : "by_hand");
    // Quem barrou a aba costuma barrar isto também: o texto fica marcado, pronto para copiar à mão.
    if (!isCopied && text.current) getSelection()?.selectAllChildren(text.current);
  };
  return (
    <div>
      <p className={styles.note}>{words.blocked}</p>
      <p ref={text} className={styles.text}>
        {message.text}
      </p>
      <div className={styles.line}>
        <Button look="quiet" reserve={[words.copy, words.copied]} onClick={() => void take()}>
          {copied === "copied" ? words.copied : words.copy}
        </Button>
        <ButtonLink look="text" href={message.whatsappUrl} target="_blank" rel="noopener noreferrer">
          {words.open}
        </ButtonLink>
      </div>
      <p role="status" className={styles.note}>
        {copied === "by_hand" && system.copyByHand}
      </p>
    </div>
  );
}
