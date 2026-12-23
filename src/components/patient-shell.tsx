import type { CSSProperties, ReactNode } from "react";
import { Fruit, type FruitName } from "./fruit";
import styles from "./patient-shell.module.css";

interface Props {
  title: string;
  lead: string;
  fruit: FruitName;
  aside?: ReactNode;
  children: ReactNode;
}

/** Em telas estreitas só aparece uma faixa: estes cortes deixam a fruta, e não só as folhas, dentro dela. */
const CROPS: Record<FruitName, string> = { jambo: "-34%", mamao: "-52%", cacau: "-14%" };

export function PatientShell({ title, lead, fruit, aside, children }: Props) {
  return (
    <div className={styles.shell}>
      <div className={styles.side} style={{ "--crop": CROPS[fruit] } as CSSProperties}>
        <Fruit name={fruit} priority />
      </div>
      <div className={styles.work}>
        <div className="stack">
          <h1>{title}</h1>
          <p className={styles.lead}>{lead}</p>
          {aside}
        </div>
        <div className="stack">{children}</div>
      </div>
    </div>
  );
}
