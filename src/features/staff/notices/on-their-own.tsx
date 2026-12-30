"use client";

import type { ReactNode } from "react";
import type { NoticeView, SendingView } from "@/application/contracts";
import { consent } from "@/content/consent";
import { notices as words } from "@/content/notices";
import type { PatientNoticeKind } from "@/domain/notices/types";
import { slotAt } from "@/domain/scheduling/time";
import { useNow } from "@/features/shell";
import { Disclosure } from "@/features/ui";
import styles from "./notices.module.css";

type Sent = SendingView["sent"][number];

/** Quem quer conferir quer saber da última. As outras ficam a um toque. */
const SHOWN = 4;

/** O que ainda vai e o que já foi. Nada aqui pede um toque. */
export function OnTheirOwn({ waiting, sent }: { waiting: NoticeView[]; sent: Sent[] }) {
  const { day: today } = slotAt(useNow());
  const line = ({ id, kind, sentAt, appointment }: Sent) => (
    <Line key={id} name={appointment.patient.name} kind={kind}>
      {words.automatic.sentAt(slotAt(sentAt), today)}
    </Line>
  );
  const older = sent.slice(SHOWN);
  return (
    <>
      {sent.length > 0 && (
        <section aria-labelledby="notices-sent" className={styles.group}>
          <h2 id="notices-sent" className={styles.heading}>
            {words.automatic.sent}
          </h2>
          <ul>{sent.slice(0, SHOWN).map(line)}</ul>
          {older.length > 0 && (
            <div className={styles.more}>
              <Disclosure open={words.automatic.moreSent(older.length)} close={consent.readLess}>
                <ul>{older.map(line)}</ul>
              </Disclosure>
            </div>
          )}
        </section>
      )}
      {waiting.length > 0 && (
        <section className={styles.group}>
          <Disclosure open={words.automatic.waiting(waiting.length)} close={consent.readLess}>
            <ul>
              {waiting.map(({ id, kind, appointment }) => (
                <Line key={id} name={appointment.patient.name} kind={kind}>
                  {words.visit(appointment)}
                </Line>
              ))}
            </ul>
          </Disclosure>
        </section>
      )}
    </>
  );
}

function Line({ name, kind, children }: { name: string; kind: PatientNoticeKind; children: ReactNode }) {
  return (
    <li className={styles.line}>
      <span className={styles.name}>{name}</span>
      <span className={styles.reason}>{words.automatic.names[kind]}</span>
      <span className={styles.visit}>{children}</span>
    </li>
  );
}
