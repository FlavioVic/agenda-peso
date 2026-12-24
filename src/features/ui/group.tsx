import { useId, type KeyboardEvent, type ReactNode } from "react";
import { classes } from "./classes";
import styles from "./group.module.css";
import { Problem } from "./problem";

interface GroupProps {
  legend: string;
  /** Quase sempre o título da tela já é a pergunta, e o nome do grupo fica só para quem ouve. */
  showLegend?: boolean | undefined;
  role?: "radiogroup" | "group";
  problem?: string | null | undefined;
  isOff?: boolean | undefined;
  isLoading?: boolean | undefined;
  className?: string | undefined;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  children: ReactNode;
}

/** Um grupo de respostas com nome, e o problema dele dito antes das opções. */
export function Group(props: GroupProps) {
  const { legend, showLegend, role = "radiogroup", problem, isOff, isLoading, className, onKeyDown, children } = props;
  const problemId = useId();
  return (
    <fieldset
      className={classes(styles.group, className)}
      role={role}
      disabled={isOff}
      aria-busy={isLoading || undefined}
      // Um grupo de rádio pode estar errado inteiro. Um rádio sozinho, não: ele não aceita este atributo.
      aria-invalid={(role === "radiogroup" && Boolean(problem)) || undefined}
      aria-describedby={problem ? problemId : undefined}
      onKeyDown={onKeyDown}
    >
      <legend className={showLegend ? styles.legend : styles.unseen}>{legend}</legend>
      <Problem id={problemId}>{problem}</Problem>
      {children}
    </fieldset>
  );
}
