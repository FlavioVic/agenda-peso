"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { consent } from "@/content/consent";
import { CloseIcon } from "@/design";
import styles from "./panel.module.css";

interface PanelProps {
  title: string;
  /** O que está escrito logo embaixo do nome: dia, hora, tipo. */
  about?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** A partir daqui o painel cabe ao lado da semana. O mesmo número está em `week-screen.module.css`. */
const BESIDE = "(min-width: 68em)";

/** O que se abre ao lado da semana. No celular toma o lugar do dia, e nunca fica por cima dele. */
export function Panel({ title, about, onClose, children }: PanelProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);

  useEffect(() => {
    // Quem já trouxe o foco para dentro, como a busca do encaixe, fica com ele.
    if (!panel.current?.contains(document.activeElement)) heading.current?.focus({ preventScroll: true });
    // Ao lado da semana ele já está à vista; embaixo ou em cima dela, precisa aparecer.
    if (!window.matchMedia(BESIDE).matches) panel.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <section
      ref={panel}
      className={styles.panel}
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.stopPropagation();
        onClose();
      }}
    >
      <div className={styles.head}>
        <h2 ref={heading} tabIndex={-1} className={styles.title}>
          {title}
        </h2>
        <button type="button" className={styles.close} aria-label={consent.readLess} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      {about}
      <div className={styles.body}>{children}</div>
    </section>
  );
}
