"use client";

import { useEffect, useRef } from "react";
import type { ScreenProps } from "@/application/contracts";
import { slotAt } from "@/domain/scheduling/time";
import { useNavigation, useNow } from "@/features/shell";
import { DayList } from "./day-list";
import { freshness, momentOf } from "./moment";
import { News } from "./news";
import { NextHead } from "./next-head";
import { NextNotes } from "./next-notes";
import styles from "./today.module.css";
import { Unresolved } from "./unresolved";

/** O dia de quem atende. Em cinco segundos: quem é a próxima, a que horas e do que cuidar. */
export function TodayScreen({ initial }: ScreenProps<"TodayScreen">) {
  const now = slotAt(useNow());
  const navigation = useNavigation();
  const moment = momentOf(initial.next, now);

  // Só o que muda depois de abrir pede dados novos: o que acabou de chegar já está certo.
  const state = freshness(initial, now);
  const seen = useRef({ state, initial });
  useEffect(() => {
    const isNewData = seen.current.initial !== initial;
    const isStale = !isNewData && seen.current.state !== state;
    seen.current = { state, initial };
    if (isStale) navigation.refresh();
  }, [state, initial, navigation]);

  return (
    <div className={styles.screen}>
      <NextHead next={initial.next} moment={moment} now={now} />
      <div className={styles.table}>
        <NextNotes next={initial.next} moment={moment} />
        <Unresolved appointments={initial.unresolved} today={now.day} />
        <div className={styles.day} data-place="day">
          <DayList agenda={initial} now={now} next={initial.next?.appointment.id ?? null} />
          <News items={initial.news} />
        </div>
      </div>
    </div>
  );
}
