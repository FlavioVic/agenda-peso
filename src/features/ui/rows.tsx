import type { ReactNode } from "react";
import { Link, type Path } from "@/features/shell";
import { classes } from "./classes";
import styles from "./rows.module.css";

interface RowsProps {
  /** Nome da lista, para quem ouve a tela. */
  label?: string;
  /** Tantos lugares vazios, na altura de uma linha, enquanto a lista não chega. */
  isLoading?: number | undefined;
  children?: ReactNode;
}

/** Lista escrita na pedra: uma linha por item, separadas por um fio de fora a fora. */
export function Rows({ label, isLoading, children }: RowsProps) {
  return (
    <ul className={styles.rows} aria-label={label} aria-busy={isLoading ? true : undefined}>
      {isLoading
        ? Array.from({ length: isLoading }, (_, index) => (
            <li key={index} className={classes(styles.row, styles.empty)} aria-hidden="true" />
          ))
        : children}
    </ul>
  );
}

interface RowProps {
  /** Antes do nome, numa coluna própria: a hora. */
  lead?: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  /** À direita, a situação em palavra: "Mandou". */
  aside?: ReactNode;
  /** Botões da linha. Com eles, só o nome é que leva à outra tela. */
  actions?: ReactNode;
  to?: Path;
  onPress?: () => void;
  /** É esta agora, ou foi a escolhida: a linha ganha peso e o fio acende. */
  isCurrent?: boolean;
  /** Já passou, foi cancelada ou não se aplica mais. */
  isFaded?: boolean;
}

export function Row({ lead, title, detail, aside, actions, to, onPress, isCurrent, isFaded }: RowProps) {
  const face = (
    <>
      <span className={styles.title}>{title}</span>
      {aside && <span className={styles.aside}>{aside}</span>}
      {detail && <span className={styles.detail}>{detail}</span>}
    </>
  );
  const current = isCurrent ? "true" : undefined;
  return (
    <li
      className={classes(
        styles.row,
        Boolean(to || onPress) && styles.touchable,
        isCurrent && styles.current,
        isFaded && styles.faded,
      )}
    >
      {lead !== undefined && <span className={styles.lead}>{lead}</span>}
      {to ? (
        <Link to={to} className={styles.main} aria-current={current}>
          {face}
        </Link>
      ) : onPress ? (
        <button type="button" className={styles.main} aria-current={current} onClick={onPress}>
          {face}
        </button>
      ) : (
        <div className={styles.main}>{face}</div>
      )}
      {actions && <div className={styles.actions}>{actions}</div>}
    </li>
  );
}

/** Onde o dia está: um fio de latão que atravessa a lista, com a hora. */
export function NowRow({ label, time }: { label: string; time: string }) {
  return (
    <li className={styles.now}>
      <span className={styles.time}>
        <span className={styles.unseen}>{label} </span>
        {time}
      </span>
    </li>
  );
}
