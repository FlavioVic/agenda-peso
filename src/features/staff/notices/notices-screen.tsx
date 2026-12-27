"use client";

import { useEffect, useRef } from "react";
import type { NoticeView, ScreenProps } from "@/application/contracts";
import { consent } from "@/content/consent";
import { notices as words } from "@/content/notices";
import { isDue } from "@/domain/notices/queue";
import { Page } from "@/features/staff/shell";
import { Button, Disclosure, Notice } from "@/features/ui";
import { groupNotices } from "./line-up";
import styles from "./notices.module.css";
import { Turn } from "./turn";
import { useQueue, type Queue } from "./use-queue";

/** Um aviso por vez, sempre no mesmo lugar: abrir, voltar, dizer que mandou, e o próximo já está embaixo do dedo. */
export function NoticesScreen({ initial }: ScreenProps<"NoticesScreen">) {
  const queue = useQueue(initial);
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
    <Page id="notices" title={words.title} hint={open.some(isDue) ? words.due(amount) : null}>
      <div className={styles.columns}>
        <div ref={turn} className={styles.turn}>
          {current ? (
            <Turn key={current.id} notice={current} queue={queue} />
          ) : (
            <p tabIndex={-1} data-turn className={styles.nothing}>
              {words.empty}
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
        {open.length > 0 && (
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
          </div>
        )}
      </div>
    </Page>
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
