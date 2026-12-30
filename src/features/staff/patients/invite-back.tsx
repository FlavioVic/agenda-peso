"use client";

import { useState } from "react";
import type { Day, PreparedMessage } from "@/application/contracts";
import { invite as words } from "@/content/patients";
import { system } from "@/content/system";
import { WhatsAppIcon } from "@/design";
import { slotAt } from "@/domain/scheduling/time";
import { useGateway, useNow } from "@/features/shell";
import { BlockedMessage, openMessageTab, useAction } from "@/features/staff/shell";
import { Button } from "@/features/ui";
import { classes } from "@/features/ui/classes";
import styles from "./invite-back.module.css";

interface InviteBackProps {
  patient: { id: string; name: string; calledOn: Day | null };
  /** Na lista, o botão é uma palavra só no fim da linha. */
  inLine?: boolean;
}

/** Chama quem veio e não marcou a volta: o WhatsApp abre com a mensagem e o link de marcar, e quem envia é a pessoa. */
export function InviteBack({ patient: { id, name, calledOn }, inLine = false }: InviteBackProps) {
  const gateway = useGateway("staff");
  const today = slotAt(useNow()).day;
  const { run, isWorking, problem, setProblem } = useAction();
  const [justCalled, setJustCalled] = useState<Day | null>(null);
  const [blocked, setBlocked] = useState<PreparedMessage | null>(null);
  const day = justCalled ?? calledOn;

  const call = async () => {
    const tab = openMessageTab();
    const result = await run(() => gateway.inviteBack(id));
    if (!result?.ok) {
      tab.close();
      if (result) setProblem(words.errors[result.error]);
      return;
    }
    tab.go(result.value.whatsappUrl);
    setBlocked(tab.isBlocked ? result.value : null);
    if (!tab.isBlocked) setJustCalled(today);
  };

  return (
    <div className={classes(styles.block, inLine && styles.inLine)}>
      <Button
        look={inLine ? "text" : "quiet"}
        icon={<WhatsAppIcon size="1.25rem" />}
        aria-label={isWorking ? undefined : words.callOf(name)}
        waiting={isWorking ? system.working : null}
        reserve={[system.working]}
        onClick={() => void call()}
      >
        {inLine ? words.call : words.callOnWhatsApp}
      </Button>
      <p role="status" className={styles.called}>
        {day && words.calledOn(day, today)}
      </p>
      {blocked && <BlockedMessage message={blocked} />}
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}
        </p>
      )}
    </div>
  );
}
