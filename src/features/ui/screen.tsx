"use client";

import type { FormEvent, ReactNode } from "react";
import { Signature } from "@/design";
import { classes } from "./classes";
import bar from "./screen-bar.module.css";
import styles from "./screen.module.css";
import { TextTurn, type Direction } from "./text-turn";
import { Title } from "./title";
import { useSecondTap } from "./use-second-tap";
import { useStuck } from "./use-stuck";

interface ScreenProps {
  /** Muda quando a tela muda: é o que faz o texto trocar e o foco ir para o título. */
  id: string;
  direction?: Direction;
  title: ReactNode;
  hint?: ReactNode;
  /** À direita do nome do produto: "3 de 11". */
  progress?: ReactNode;
  /** Também no alto, em volta do progresso: "Salvo" antes dele, "Sair" depois. */
  saved?: string | null;
  exit?: ReactNode;
  children?: ReactNode;
  /** A linha de baixo: voltar e desistir à esquerda, a ação à direita. É a única da tela. */
  back?: ReactNode;
  leave?: ReactNode;
  action?: ReactNode;
  /** O que deu errado ao guardar ou mandar. Fica logo acima da linha de baixo. */
  status?: string | null;
  /** Tem campo de texto: a ação vem logo depois do campo, onde o teclado do celular não a esconde. */
  hasField?: boolean;
  /** Tela de ler e responder: no computador, coluna mais larga e letra maior. */
  isRoomy?: boolean;
  /** Enter vale pelo botão `type="submit"`. */
  onSubmit?: () => void;
}

/** A tela do paciente: o nome no alto, a coluna de texto na sombra e uma linha de baixo só. Vai dentro de `Stage`. */
export function Screen(props: ScreenProps) {
  const { id, direction, title, hint, progress, saved, exit, children } = props;
  const { back, leave, action, status, hasField, isRoomy, onSubmit } = props;
  const { end, isStuck } = useStuck();
  const ignoreSecondTap = useSecondTap(id);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit?.();
  };
  return (
    <main className={classes(styles.screen, isRoomy && styles.roomy)} onClickCapture={ignoreSecondTap}>
      <header className={styles.head}>
        <span className={styles.name}>
          <Signature capHeight={16} />
        </span>
        <div className={styles.aside}>
          {saved !== undefined && (
            <p role="status" className={styles.saved}>
              {saved}
            </p>
          )}
          {progress && <p className={styles.progress}>{progress}</p>}
          {exit}
        </div>
      </header>
      {/* Sempre `form`: se um passo fosse e o seguinte não, a coluna seria montada de novo no meio da troca. */}
      <form className={classes(styles.column, hasField && bar.typing)} onSubmit={submit} noValidate>
        <TextTurn id={id} direction={direction}>
          <Title screenId={id} hint={hint}>
            {title}
          </Title>
          <div className={styles.content}>{children}</div>
        </TextTurn>
        <div className={bar.bar} data-stuck={isStuck || undefined}>
          <p role="status" className={classes(bar.status, status !== undefined && bar.kept)}>
            {status}
          </p>
          {(back || leave || action) && (
            <div className={bar.line}>
              {back}
              {leave}
              {action && <div className={bar.action}>{action}</div>}
            </div>
          )}
        </div>
        <span ref={end} className={bar.end} />
      </form>
    </main>
  );
}
