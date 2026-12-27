import type { ReactNode } from "react";
import { BareStone } from "@/features/stage";
import { Title } from "@/features/ui";
import styles from "./page.module.css";

interface PageProps {
  /** Muda quando a tela muda: é o que leva o foco ao título. */
  id: string;
  title: ReactNode;
  hint?: ReactNode;
  /** Na linha do título, à direita: "Encaixar", "Bloquear". */
  actions?: ReactNode;
  children: ReactNode;
}

/** Uma página do painel na pedra vazia: a margem da moldura, o título e o que vem embaixo. Hoje não usa, porque tem a mesa. */
export function Page({ id, title, hint, actions, children }: PageProps) {
  return (
    <div className={styles.page}>
      <BareStone className={styles.stone ?? ""} />
      <div className={styles.top}>
        <Title screenId={id} hint={hint}>
          {title}
        </Title>
        {actions && <div className={styles.actions}>{actions}</div>}
      </div>
      {children}
    </div>
  );
}
