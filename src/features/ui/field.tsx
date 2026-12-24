import { useId, type ReactNode } from "react";
import { classes } from "./classes";
import styles from "./field.module.css";
import { tie } from "./tie";

/** O que todo campo aceita. O texto vem sempre de quem usa. */
export interface FieldProps {
  label: string;
  /** Some da vista, não do leitor de tela. Para quando o título da tela já é a pergunta. */
  hideLabel?: boolean | undefined;
  hint?: string | undefined;
  /** Toma o lugar da dica, na mesma linha: nada embaixo se mexe. */
  problem?: string | null | undefined;
  /** À direita da linha de baixo: quanto ainda cabe. */
  note?: string | null | undefined;
  isOff?: boolean | undefined;
  /** O valor ainda está chegando. */
  isLoading?: boolean | undefined;
  className?: string | undefined;
}

export interface ControlProps {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
  "aria-busy": true | undefined;
  disabled: boolean | undefined;
  readOnly: boolean | undefined;
}

interface FieldShellProps extends FieldProps {
  /** `group` quando o campo tem mais de um controle: dia, mês e ano. */
  as?: "label" | "group";
  children: (control: ControlProps) => ReactNode;
}

/** Nome em cima, linha de escrever no meio, dica ou problema embaixo. A linha é que acende, não uma caixa. */
export function FieldShell(props: FieldShellProps) {
  const { label, hideLabel, hint, problem, note, isOff, isLoading, className, as = "label", children } = props;
  const id = useId();
  const words = problem ?? hint;
  const name = classes(styles.label, hideLabel && styles.unseen);
  const control: ControlProps = {
    id,
    "aria-describedby": words || note ? `${id}-words` : undefined,
    "aria-invalid": problem ? true : undefined,
    "aria-busy": isLoading || undefined,
    disabled: isOff,
    readOnly: isLoading,
  };
  const body = (
    <>
      {children(control)}
      <p id={`${id}-words`} className={styles.words}>
        <span className={problem ? styles.problem : undefined}>{tie(words)}</span>
        {note && <span className={styles.note}>{note}</span>}
      </p>
    </>
  );
  return as === "group" ? (
    <fieldset
      className={classes(styles.field, className)}
      disabled={isOff}
      aria-describedby={control["aria-describedby"]}
    >
      <legend className={name}>{label}</legend>
      {body}
    </fieldset>
  ) : (
    <div className={classes(styles.field, className)}>
      <label htmlFor={id} className={name}>
        {label}
      </label>
      {body}
    </div>
  );
}
