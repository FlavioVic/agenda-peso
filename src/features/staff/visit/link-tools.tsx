"use client";

import { useState } from "react";
import { system } from "@/content/system";
import { visit as words } from "@/content/visit";
import { useGateway } from "@/features/shell";
import { SendMessage, useAction } from "@/features/staff/shell";
import { Button, Confirm } from "@/features/ui";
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
  const [isCopied, setCopied] = useState(false);
  /** A dúvida só existe para quem está mandando: solta na tela, parece um problema que aconteceu. */
  const [isSending, setSending] = useState(false);

  const renew = () =>
    run(async () => {
      setLink(await gateway.renewPrivateLink(appointmentId));
      setCopied(false);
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
            onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}
          >
            {isCopied ? words.link.copied : words.link.copy}
          </Button>
        </div>
      )}
    </>
  );
}
