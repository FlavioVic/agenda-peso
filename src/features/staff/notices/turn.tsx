"use client";

import { useEffect, useRef, useState } from "react";
import type { NoticeView, PreparedNotice } from "@/application/contracts";
import { notices as words } from "@/content/notices";
import { system } from "@/content/system";
import { WhatsAppIcon } from "@/design";
import { formatPhone } from "@/domain/patient/phone";
import { slotAt } from "@/domain/scheduling/time";
import { Link, paths, useNow } from "@/features/shell";
import { Button, ButtonLink } from "@/features/ui";
import { isDue } from "./line-up";
import styles from "./turn.module.css";
import type { Queue } from "./use-queue";

/** O aviso da vez: para quem, por quê, para quando, e a conversa pronta a um toque. */
export function Turn({ notice, queue }: { notice: NoticeView; queue: Queue }) {
  const { day: today } = slotAt(useNow());
  const { appointment, kind } = notice;
  const step = queue.stepOf(notice);
  const question = useRef<HTMLParagraphElement>(null);
  const shown = useRef(step.name);

  useEffect(() => {
    if (shown.current !== step.name && step.name === "asking") question.current?.focus({ preventScroll: true });
    shown.current = step.name;
  }, [step.name]);

  return (
    <section aria-labelledby="notice-turn">
      <h2 id="notice-turn" tabIndex={-1} data-turn className={styles.name}>
        <Link to={paths.patient(appointment.patient.id)}>{appointment.patient.name}</Link>
      </h2>
      <p className={styles.reason}>{words.reasons[kind]}</p>
      <p className={styles.when}>{words.visit(appointment)}</p>
      <p className={styles.phone}>{formatPhone(appointment.patient.phone)}</p>
      {!isDue(notice) && <p className={styles.phone}>{words.sendOn(slotAt(notice.dueAt).day, today)}</p>}

      {step.name === "ready" ? (
        <div className={styles.answers}>
          <Button
            wide
            icon={<WhatsAppIcon size="1.25rem" />}
            aria-label={words.openFor(appointment.patient.name)}
            waiting={queue.isWorking ? system.working : null}
            onClick={() => queue.send(notice)}
          >
            {words.open}
          </Button>
          <Button look="text" disabled={queue.isWorking} onClick={() => queue.dismiss(notice)}>
            {words.dismiss}
          </Button>
        </div>
      ) : (
        <>
          {step.blocked && <Blocked message={step.blocked} />}
          <p ref={question} tabIndex={-1} className={styles.question}>
            {words.didYouSend}
          </p>
          <div className={styles.answers}>
            <Button wide waiting={queue.isWorking ? system.working : null} onClick={() => queue.markSent(notice)}>
              {words.sent}
            </Button>
            <Button look="text" disabled={queue.isWorking} onClick={() => queue.notYet(notice)}>
              {words.notYet}
            </Button>
          </div>
        </>
      )}
      <p role="alert" className={styles.problem}>
        {queue.problem}
      </p>
    </section>
  );
}

/** O navegador não abriu a aba: a mensagem inteira fica aqui, para copiar e colar na conversa. */
function Blocked({ message }: { message: PreparedNotice }) {
  const [isCopied, setCopied] = useState(false);
  return (
    <div className={styles.blocked}>
      <p className={styles.phone}>{words.blocked}</p>
      <p className={styles.text}>{message.text}</p>
      <div className={styles.pair}>
        <Button
          look="quiet"
          reserve={[words.copy, words.copied]}
          onClick={() =>
            void navigator.clipboard.writeText(message.text).then(
              () => setCopied(true),
              // Sem licença para copiar, o texto continua à vista e se seleciona num toque.
              () => setCopied(false),
            )
          }
        >
          {isCopied ? words.copied : words.copy}
        </Button>
        <ButtonLink look="text" href={message.whatsappUrl} target="_blank" rel="noopener noreferrer">
          {words.open}
        </ButtonLink>
      </div>
    </div>
  );
}
