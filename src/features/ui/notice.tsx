import type { ReactNode } from "react";
import { classes } from "./classes";
import styles from "./notice.module.css";
import { tie } from "./tie";

interface NoticeProps {
  /** `alert`: precisa de alguma coisa da pessoa. `plain`: só conta. */
  tone?: "plain" | "alert";
  action?: ReactNode;
  children: ReactNode;
}

/**
 * Uma linha que conta o que houve, no fluxo da tela. Fica até deixar de valer: nada some sozinho enquanto alguém lê.
 * Não é região viva: quem anuncia é o `status` da tela.
 */
export function Notice({ tone = "plain", action, children }: NoticeProps) {
  return (
    <div className={classes(styles.notice, tone === "alert" && styles.alert)}>
      <p>{tie(children)}</p>
      {action}
    </div>
  );
}
