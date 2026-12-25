"use client";

import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import { Link, type Path } from "@/features/shell";
import styles from "./button.module.css";
import { classes } from "./classes";
import plate from "./plate.module.css";
import { lightFromTouch } from "./thread";
import thread from "./thread.module.css";

interface LookProps {
  /**
   * `main`: a chapa de latão, uma por tela. `hollow`: no lugar dela, quando a ação é passar adiante. `quiet`: palavra com
   * fio. `text`: voltar, sair e o que é menor.
   */
  look?: "main" | "hollow" | "quiet" | "text" | undefined;
  /** Para apagar, cancelar e o que não tem volta. */
  danger?: boolean | undefined;
  /** Ocupa a coluna inteira também no computador. No celular a chapa já ocupa. */
  wide?: boolean | undefined;
  icon?: ReactNode;
  /** Outras palavras que este botão pode mostrar. O lugar delas já fica guardado, e a troca não mexe na largura. */
  reserve?: readonly string[] | undefined;
  children: ReactNode;
}

interface ButtonProps extends LookProps, Omit<ComponentPropsWithRef<"button">, "children" | "className"> {
  /** O que ele diz enquanto espera. Com texto aqui, não aceita outro toque. */
  waiting?: string | null | undefined;
}

export function Button({
  look = "main",
  danger,
  wide,
  icon,
  reserve = [],
  waiting,
  disabled = false,
  type = "button",
  children,
  onClick,
  ...props
}: ButtonProps) {
  const isOff = disabled || Boolean(waiting);
  return (
    <button
      {...props}
      type={type}
      className={lookOf({ look, danger, wide })}
      // Continua no caminho do teclado, para quem ouve a tela saber que ele existe e o que falta.
      aria-disabled={isOff || undefined}
      aria-busy={waiting ? true : undefined}
      onPointerDown={lightFromTouch}
      onClick={(event: MouseEvent<HTMLButtonElement>) => (isOff ? event.preventDefault() : onClick?.(event))}
    >
      <Face look={look} icon={icon} reserve={reserve}>
        {waiting || children}
      </Face>
    </button>
  );
}

interface ButtonLinkProps extends LookProps, Omit<ComponentPropsWithRef<"a">, "children" | "className" | "href"> {
  /** Dentro do produto. */
  to?: Path;
  /** Fora dele: conversa, mapa, chamada, arquivo. */
  href?: string;
}

/** Leva a outro lugar, com a mesma cara do botão. */
export function ButtonLink({
  look = "main",
  danger,
  wide,
  icon,
  reserve,
  children,
  to,
  href,
  ...props
}: ButtonLinkProps) {
  const shared = { ...props, className: lookOf({ look, danger, wide }), onPointerDown: lightFromTouch };
  const face = (
    <Face look={look} icon={icon} reserve={reserve}>
      {children}
    </Face>
  );
  return to ? (
    <Link {...shared} to={to}>
      {face}
    </Link>
  ) : (
    <a {...shared} href={href}>
      {face}
    </a>
  );
}

const isPlate = (look: LookProps["look"]) => look === "main" || look === "hollow";

const lookOf = ({ look = "main", danger, wide }: Pick<LookProps, "look" | "danger" | "wide">) =>
  classes(
    styles.button,
    isPlate(look) ? plate.main : styles[look],
    look === "hollow" && plate.hollow,
    danger && styles.danger,
    wide && plate.wide,
  );

function Face({ look, icon, reserve = [], children }: Pick<LookProps, "look" | "icon" | "reserve" | "children">) {
  return (
    <>
      {icon}
      <span className={classes(styles.words, !isPlate(look) && thread.thread)} data-thread>
        <span>{children}</span>
        {reserve.map((words) => (
          <span key={words} className={styles.held} aria-hidden="true">
            {words}
          </span>
        ))}
      </span>
    </>
  );
}
