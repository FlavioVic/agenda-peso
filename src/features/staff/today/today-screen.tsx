"use client";

import { useEffect, useRef } from "react";
import type { ScreenProps } from "@/application/contracts";
import { today } from "@/content/today";
import { slotAt } from "@/domain/scheduling/time";
import { paths, useNavigation, useNow } from "@/features/shell";
import { ButtonLink } from "@/features/ui";
import { Desk, Sheet } from "@/features/staff/shell";
import { DayList } from "./day-list";
import { freshness, momentOf } from "./moment";
import { News } from "./news";
import { NextHead } from "./next-head";
import { NextNotes } from "./next-notes";
import styles from "./today.module.css";
import { Unresolved } from "./unresolved";

/**
 * O dia de quem atende. Em cinco segundos: quem é a próxima, a que horas e do que cuidar. A mesa está na luz da hora
 * dela, e em cima da agenda está a folha do dia.
 */
export function TodayScreen({ initial }: ScreenProps<"TodayScreen">) {
  const now = slotAt(useNow());
  const navigation = useNavigation();
  const { next } = initial;
  const moment = momentOf(next, now);
  const light = next?.appointment.start ?? now.start;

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
      <Desk minutes={light} />
      <div className={styles.table}>
        <div className={styles.next}>
          <NextHead next={next} moment={moment} now={now} isClosed={initial.isClosed} />
          <NextNotes next={next} moment={moment} />
          {!next && initial.isClosed && (
            <ButtonLink wide to={paths.settings}>
              {today.day.openHours}
            </ButtonLink>
          )}
        </div>
        <Sheet minutes={light} className={styles.sheet}>
          <DayList agenda={initial} now={now} next={next?.appointment.id ?? null} />
        </Sheet>
        <Unresolved appointments={initial.unresolved} today={now.day} />
        <News items={initial.news} />
      </div>
    </div>
  );
}
