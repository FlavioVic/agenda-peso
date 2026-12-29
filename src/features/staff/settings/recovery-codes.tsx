"use client";

import { useEffect, useRef, useState } from "react";
import { security } from "@/content/settings";
import { system } from "@/content/system";
import { Button } from "@/features/ui";
import { copy } from "@/features/ui/copy";
import styles from "./recovery-codes.module.css";

const words = security.totp.recovery;

interface RecoveryCodesProps {
  codes: string[];
  /** Para que serve cada um. */
  why?: string;
  onDone: () => void;
}

export function RecoveryCodes({ codes, why = words.why, onDone }: RecoveryCodesProps) {
  const title = useRef<HTMLHeadingElement>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    // Os oito à vista, e não só o título: a tela pode ter acabado de ser refeita no pé da janela.
    title.current?.parentElement?.scrollIntoView({ block: "center" });
    // Fechar a aba agora é perder os códigos.
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <div className={styles.codes} data-print>
      <h4 ref={title} tabIndex={-1} className={styles.title}>
        {words.title}
      </h4>
      <p>{`${words.hint} ${why}`}</p>
      <ol className={styles.list}>
        {codes.map((code) => (
          <li key={code}>{`${code.slice(0, 5)} ${code.slice(5)}`}</li>
        ))}
      </ol>
      <div className={styles.actions}>
        <Button
          look="quiet"
          onClick={async () => setStatus((await copy(codes.join("\n"))) ? words.copied : system.copyByHand)}
        >
          {words.copy}
        </Button>
        <Button look="quiet" onClick={() => window.print()}>
          {words.print}
        </Button>
        <Button look="quiet" onClick={onDone}>
          {words.finish}
        </Button>
      </div>
      <p role="status" className={styles.status}>
        {status}
      </p>
    </div>
  );
}
