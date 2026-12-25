"use client";

import { useId, useState } from "react";
import type { SecurityView } from "@/application/contracts";
import { security as words } from "@/content/settings";
import { AccessList } from "./access-list";
import { PasswordForm } from "./password-form";
import { SecondFactor } from "./second-factor";
import styles from "./settings.module.css";
import { Sessions } from "./sessions";

/** Senha, código, aparelhos e o que foi aberto. Nada daqui espera o "Salvar ajustes": cada botão vale na hora. */
export function SecurityPart({ initial }: { initial: SecurityView }) {
  const id = useId();
  const [security, setSecurity] = useState(initial);
  /** Trocar a senha, ligar ou desligar o código derruba os outros aparelhos no servidor. A lista acompanha. */
  const keepOnlyThis = (next: Partial<SecurityView> = {}) =>
    setSecurity((before) => ({ ...before, ...next, sessions: before.sessions.filter(({ current }) => current) }));

  return (
    <section aria-labelledby={id} className={styles.security}>
      <h2 id={id} className={styles.heading}>
        {words.heading}
      </h2>
      <div className={styles.parts}>
        <div className={styles.part}>
          <PasswordForm onChange={() => keepOnlyThis()} />
          <SecondFactor isOn={security.totpEnabled} onSwitch={(totpEnabled) => keepOnlyThis({ totpEnabled })} />
        </div>
        <div className={styles.part}>
          <Sessions
            sessions={security.sessions}
            onEnd={(ended) =>
              setSecurity((before) => ({ ...before, sessions: before.sessions.filter(({ id }) => id !== ended) }))
            }
            onEndOthers={() => keepOnlyThis()}
          />
          <p className={styles.soft}>{words.dataRequests}</p>
        </div>
        <div className={styles.part}>
          <AccessList />
        </div>
      </div>
    </section>
  );
}
