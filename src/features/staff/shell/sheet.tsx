import type { CSSProperties, ReactNode } from "react";
import type { Minutes } from "@/application/contracts";
import { classes } from "@/features/ui/classes";
import { sheetLight } from "./daylight";
import styles from "./sheet.module.css";

interface SheetProps {
  /** A mesma hora da mesa: a folha está debaixo da mesma luz. */
  minutes: Minutes;
  /** De 0 a 1, quanto da consulta já passou. O fio de latão anda na beirada de cima. */
  progress?: number | null;
  className?: string | undefined;
  children: ReactNode;
}

/** Uma folha solta em cima da agenda: é onde quem atende escreve e decide. */
export function Sheet({ minutes, progress = null, className, children }: SheetProps) {
  const { paper, shade } = sheetLight(minutes);
  const style = { "--paper": paper, "--shade": shade, "--done": progress ?? 0 } as CSSProperties;
  return (
    <div
      className={classes(styles.sheet, progress !== null && styles.running, className)}
      data-surface="paper"
      style={style}
    >
      {children}
    </div>
  );
}
