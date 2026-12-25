"use client";

import { useId, type ReactNode } from "react";
import { Unfold } from "@/features/ui";
import styles from "./line.module.css";

interface SettingLineProps {
  label: string;
  /** Como está hoje: é o que se veio conferir, sem precisar abrir. */
  value?: string | undefined;
  isOpen: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** Um ajuste por linha: fechado diz como está, aberto deixa mudar ali mesmo. */
export function SettingLine({ label, value, isOpen, onToggle, children }: SettingLineProps) {
  const id = useId();
  return (
    <div className={styles.line} data-open={isOpen || undefined} data-line>
      <button type="button" className={styles.face} aria-expanded={isOpen} aria-controls={id} onClick={onToggle}>
        <span>{label}</span>
        {value && <span className={styles.value}>{value}</span>}
      </button>
      <Unfold id={id} isOpen={isOpen}>
        {/* "Das" e "Até" repetem em todo dia: sem o nome da linha, quem ouve não sabe de qual é. */}
        <div role="group" aria-label={label} className={styles.body}>
          {children}
        </div>
      </Unfold>
    </div>
  );
}
