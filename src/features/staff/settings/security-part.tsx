"use client";

import { useId, useState } from "react";
import type { SecurityView } from "@/application/contracts";
import { security as words } from "@/content/settings";
import { AccessList } from "./access-list";
import { Assistant } from "./assistant";
import { Forgotten } from "./forgotten";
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
        {!security.isShared && (
          <div className={styles.part}>
            <PasswordForm onChange={() => keepOnlyThis()} />
            <Forgotten
              left={security.recoveryCodesLeft}
              hasTotp={security.totpEnabled}
              onCreate={(recoveryCodesLeft) => setSecurity((before) => ({ ...before, recoveryCodesLeft }))}
            />
            <SecondFactor
              isOn={security.totpEnabled}
              // Ligar entrega oito códigos novos; desligar apaga os que havia.
              onSwitch={(totpEnabled) => keepOnlyThis({ totpEnabled, recoveryCodesLeft: totpEnabled ? 8 : 0 })}
            />
          </div>
        )}
        <div className={styles.part}>
          <Sessions
            sessions={security.sessions}
            onEnd={(ended) =>
              setSecurity((before) => ({ ...before, sessions: before.sessions.filter(({ id }) => id !== ended) }))
            }
            onEndOthers={() => keepOnlyThis()}
          />
          {security.connectorUrl && <Assistant url={security.connectorUrl} />}
          <p className={styles.soft}>{words.dataRequests}</p>
        </div>
        <div className={styles.part}>
          <AccessList />
        </div>
      </div>
    </section>
  );
}
