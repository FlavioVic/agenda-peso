"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { tie } from "./tie";
import styles from "./title.module.css";

/** O que está aberto agora. Vive fora do React porque a pergunta é "a página já mostrou outra tela antes desta?". */
let shown: string | null = null;

interface TitleProps {
  /** Muda quando a tela muda, mesmo que o título seja igual. */
  screenId: string;
  hint?: ReactNode;
  children: ReactNode;
}

/** O `h1`. Recebe o foco quando a tela troca, para quem ouve começar daqui; na primeira abertura, não. */
export function Title({ screenId, hint, children }: TitleProps) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (shown === screenId) return;
    const isFirst = shown === null;
    shown = screenId;
    if (isFirst) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    heading.current?.focus({ preventScroll: true });
  }, [screenId]);

  return (
    <div className={styles.block}>
      <h1 ref={heading} tabIndex={-1} className={styles.title}>
        {tie(children)}
      </h1>
      {hint && <p className={styles.hint}>{tie(hint)}</p>}
    </div>
  );
}
