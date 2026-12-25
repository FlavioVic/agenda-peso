"use client";

import { useState } from "react";
import { system } from "@/content/system";
import { visit as words } from "@/content/visit";
import { useGateway } from "@/features/shell";
import { SendMessage, useAction } from "@/features/staff/shell";
import { Button, Confirm } from "@/features/ui";
import { copy } from "@/features/ui/copy";
import styles from "./actions.module.css";
import { Done } from "./done";

interface LinkToolsProps {
  appointmentId: string;
  onDone: () => void;
}

/** Mandar o link soma mais um. Só "Gerar outro link" derruba os antigos, e por isso mora atrás de uma pergunta. */
export function LinkTools({ appointmentId, onDone }: LinkToolsProps) {
  const gateway = useGateway("staff");
  const { run, isWorking, problem } = useAction();
  const [link, setLink] = useState<string | null>(null);
  /** `by_hand`: o navegador não deixou copiar, e o link aparece escrito. */
  const [copied, setCopied] = useState<"copied" | "by_hand" | null>(null);
  /** A dúvida só existe para quem está mandando: solta na tela, parece um problema que aconteceu. */
  const [isSending, setSending] = useState(false);

  const renew = () =>
    run(async () => {
      setLink(await gateway.renewPrivateLink(appointmentId));
      setCopied(null);
      onDone();
    });

  return (
    <>
      <SendMessage
        appointmentId={appointmentId}
        kind="link"
        look="text"
        before={async () => setSending(true)}
        onSent={onDone}
      />
      {!isSending ? null : link === null ? (
        <Confirm
          look="text"
          open={words.link.wrongPerson}
          question={words.link.question}
          confirm={words.link.renew}
          keep={words.link.keep}
          waiting={isWorking ? system.working : null}
          problem={problem}
          onConfirm={() => void renew()}
        />
      ) : (
        <div>
          <Done>{words.link.done}</Done>
          <Button
            look="quiet"
            reserve={[words.link.copied]}
            onClick={async () => setCopied((await copy(link)) ? "copied" : "by_hand")}
          >
            {copied === "copied" ? words.link.copied : words.link.copy}
          </Button>
          {copied === "by_hand" && (
            <div role="status">
              <p>{system.copyByHand}</p>
              <p className={styles.link}>{link}</p>
            </div>
          )}
        </div>
      )}
    </>
  );
}
