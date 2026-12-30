"use client";

import { useEffect, useRef } from "react";
import type { NoticeView, ScreenProps, SendingView } from "@/application/contracts";
import { consent } from "@/content/consent";
import { notices as words } from "@/content/notices";
import { isDue, waitsForPerson } from "@/domain/notices/queue";
import { slotAt } from "@/domain/scheduling/time";
import { Page } from "@/features/staff/shell";
import { Button, Disclosure, Notice } from "@/features/ui";
import { groupNotices } from "./line-up";
import styles from "./notices.module.css";
import { Turn } from "./turn";
import { useQueue, type Queue } from "./use-queue";

/** Um aviso por vez, sempre no mesmo lugar: abrir, voltar, dizer que mandou, e o próximo já está embaixo do dedo. */
export function NoticesScreen({ initial }: ScreenProps<"NoticesScreen">) {
  const { sending } = initial;
  const isAutomatic = sending.mode !== "manual";
  // Sozinhas, as outras não são da conta de ninguém: quem está aqui só vê o que precisa de uma mão.
  const [forPerson, onTheirOwn] = split(initial.notices, isAutomatic);
  const queue = useQueue(forPerson);
  const { open, current, amount, message, dismissed, settled } = queue;
  const turn = useRef<HTMLDivElement>(null);
  const seen = useRef(settled);

  /** Quem ouve a tela começa pelo nome; no celular, a vista sobe até ele. */
  const goToTurn = () =>
    requestAnimationFrame(() => {
      turn.current?.querySelector<HTMLElement>("[data-turn]")?.focus({ preventScroll: true });
      turn.current?.scrollIntoView({ block: "nearest" });
    });

  useEffect(() => {
    if (seen.current === settled) return;
    seen.current = settled;
    turn.current?.querySelector<HTMLElement>("[data-turn]")?.focus({ preventScroll: true });
  }, [settled]);

  return (
    <Page
      id="notices"
      title={words.title}
      hint={open.some(isDue) ? words.due(amount) : sending.mode === "manual" ? null : words.automatic[sending.mode]}
    >
      <div className={styles.columns}>
        <div ref={turn} className={styles.turn}>
          {current ? (
            <Turn key={current.id} notice={current} queue={queue} />
          ) : (
            <p tabIndex={-1} data-turn className={styles.nothing}>
              {isAutomatic ? words.automatic.empty : words.empty}
            </p>
          )}
          <div role="status" className={styles.after}>
            {dismissed && (
              <Notice
                action={
                  <Button look="quiet" onClick={queue.undo}>
                    {words.undo}
                  </Button>
                }
              >
                {words.dismissed}
              </Notice>
            )}
            {message && <Notice>{message}</Notice>}
          </div>
        </div>
        {(open.length > 0 || isAutomatic) && (
          <div className={styles.queue}>
            {groupNotices(open).map(({ urgency, items }) => {
              const list = (
                <ul>
                  {items.map((notice) => (
                    <NoticeLine
                      key={notice.id}
                      notice={notice}
                      queue={queue}
                      onChoose={() => {
                        queue.choose(notice);
                        goToTurn();
                      }}
                    />
                  ))}
                </ul>
              );
              // O que não é para hoje fica dobrado: a conta diz que existe.
              if (urgency === "later")
                return (
                  <section key={urgency} aria-label={words.groups.later} className={styles.group}>
                    <Disclosure open={words.later(items.length)} close={consent.readLess}>
                      {list}
                    </Disclosure>
                  </section>
                );
              return (
                <section key={urgency} aria-labelledby={`notices-${urgency}`} className={styles.group}>
                  <h2 id={`notices-${urgency}`} className={styles.heading}>
                    {words.groups[urgency]}
                  </h2>
                  {list}
                </section>
              );
            })}
            {isAutomatic && <OnTheirOwn waiting={onTheirOwn} sent={sending.sent} />}
          </div>
        )}
      </div>
    </Page>
  );
}

function split(notices: NoticeView[], isAutomatic: boolean): [NoticeView[], NoticeView[]] {
  if (!isAutomatic) return [notices, []];
  const forPerson = notices.filter((notice) => waitsForPerson(notice, isAutomatic));
  return [forPerson, notices.filter((notice) => !forPerson.includes(notice))];
}

/** O que ainda vai e o que já foi, para quem quer conferir. Nada aqui pede um toque. */
function OnTheirOwn({ waiting, sent }: { waiting: NoticeView[]; sent: SendingView["sent"] }) {
  return (
    <>
      {sent.length > 0 && (
        <section aria-labelledby="notices-sent" className={styles.group}>
          <h2 id="notices-sent" className={styles.heading}>
            {words.automatic.sent}
          </h2>
          <ul>
            {sent.map(({ id, kind, sentAt, appointment }) => (
              <li key={id} className={styles.line}>
                <span className={styles.name}>{appointment.patient.name}</span>
                <span className={styles.reason}>{words.reasons[kind]}</span>
                <span className={styles.visit}>{words.automatic.sentAt(slotAt(sentAt))}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {waiting.length > 0 && (
        <section className={styles.group}>
          <Disclosure open={words.automatic.waiting(waiting.length)} close={consent.readLess}>
            <ul>
              {waiting.map(({ id, kind, appointment }) => (
                <li key={id} className={styles.line}>
                  <span className={styles.name}>{appointment.patient.name}</span>
                  <span className={styles.reason}>{words.reasons[kind]}</span>
                  <span className={styles.visit}>{words.visit(appointment)}</span>
                </li>
              ))}
            </ul>
          </Disclosure>
        </section>
      )}
    </>
  );
}

interface NoticeLineProps {
  notice: NoticeView;
  queue: Queue;
  onChoose: () => void;
}

function NoticeLine({ notice, queue, onChoose }: NoticeLineProps) {
  const { appointment, kind } = notice;
  const isAsking = queue.stepOf(notice).name === "asking";
  return (
    <li>
      <button
        type="button"
        className={styles.line}
        aria-current={notice.id === queue.current?.id ? "true" : undefined}
        onClick={onChoose}
      >
        <span className={styles.name}>{appointment.patient.name}</span>
        <span className={styles.reason}>{words.reasons[kind]}</span>
        <span className={styles.visit}>{words.visit(appointment)}</span>
        {isAsking && <span className={styles.asking}>{words.didYouSend}</span>}
      </button>
    </li>
  );
}
