"use client";

import type { FormEvent, ReactNode } from "react";
import { Signature } from "@/design";
import { classes } from "./classes";
import styles from "./screen.module.css";
import { TextTurn, type Direction } from "./text-turn";
import { Title } from "./title";
import { useStuck } from "./use-stuck";

interface ScreenProps {
  /** Muda quando a tela muda: é o que faz o texto trocar e o foco ir para o título. */
  id: string;
  direction?: Direction;
  title: ReactNode;
  hint?: ReactNode;
  /** À direita do nome do produto: "3 de 11". */
  progress?: ReactNode;
  children?: ReactNode;
  /** A linha de baixo: voltar e sair à esquerda, a ação à direita. É a única da tela. */
  back?: ReactNode;
  leave?: ReactNode;
  action?: ReactNode;
  /** A única região viva: "Salvo", "Sem internet". Fica logo acima da linha de baixo. */
  status?: string | null;
  /** Tem campo de texto: a ação vem logo depois do campo, onde o teclado do celular não a esconde. */
  hasField?: boolean;
  /** Com isto a tela é um formulário, e Enter vale pelo botão `type="submit"`. */
  onSubmit?: () => void;
}

/** A tela do paciente: o nome no alto, a coluna de texto na sombra e uma linha de baixo só. Vai dentro de `Stage`. */
export function Screen(props: ScreenProps) {
  const { id, direction, title, hint, progress, children, back, leave, action, status, hasField, onSubmit } = props;
  const { end, isStuck } = useStuck();
  const Column = onSubmit ? "form" : "div";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.();
  };
  return (
    <main className={styles.screen}>
      <header className={styles.head}>
        <span className={styles.name}>
          <Signature capHeight={16} />
        </span>
        {progress && <p className={styles.progress}>{progress}</p>}
      </header>
      <Column
        className={classes(styles.column, hasField && styles.typing)}
        {...(onSubmit && { onSubmit: submit, noValidate: true })}
      >
        <TextTurn id={id} direction={direction}>
          <Title screenId={id} hint={hint}>
            {title}
          </Title>
          <div className={styles.content}>{children}</div>
        </TextTurn>
        <div className={styles.bar} data-stuck={isStuck || undefined}>
          <p role="status" className={styles.status}>
            {status}
          </p>
          {(back || leave || action) && (
            <div className={styles.line}>
              {back}
              {leave}
              {action && <div className={styles.action}>{action}</div>}
            </div>
          )}
        </div>
        <span ref={end} className={styles.end} />
      </Column>
    </main>
  );
}
