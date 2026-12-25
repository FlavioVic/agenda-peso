"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Day, WeekView } from "@/application/contracts";
import { addDays } from "@/domain/scheduling/time";
import { useGateway, useNavigation, whatWentWrong } from "@/features/shell";

/** Enquanto a semana não chega: os dias dela com o expediente de sempre, e ninguém marcado. */
const outlineOf = ({ days, ...rest }: WeekView, monday: Day): WeekView => ({
  ...rest,
  monday,
  days: days.map(({ hours }, index) => ({ day: addDays(monday, index), hours, items: [], blocks: [] })),
});

/** A semana à vista. A de hoje vem com a página; as outras são pedidas na hora e ficam guardadas para a volta. */
export function useWeek(initial: WeekView, monday: Day) {
  const gateway = useGateway("staff");
  const navigation = useNavigation();
  const [others, setOthers] = useState<Record<Day, WeekView>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  // A de hoje chega com a página. `initial` novo quer dizer que algo mudou: a que está à vista é pedida de novo.
  useEffect(() => {
    if (monday === initial.monday) return;
    let isCurrent = true;
    gateway.week(monday).then(
      (view) => {
        // Uma resposta mais nova já pode ter chegado: a atrasada mostraria a semana de antes.
        if (!isCurrent) return;
        setOthers((before) => ({ ...before, [monday]: view }));
        setProblem(null);
      },
      (error: unknown) => isCurrent && setProblem(whatWentWrong(error)),
    );
    return () => {
      isCurrent = false;
    };
  }, [gateway, initial, monday, attempt]);

  // Alguém pode ter marcado enquanto a aba estava escondida.
  const wake = useEffectEvent(() => {
    if (document.visibilityState === "visible") navigation.refresh();
  });
  useEffect(() => {
    const listen = () => wake();
    document.addEventListener("visibilitychange", listen);
    return () => document.removeEventListener("visibilitychange", listen);
  }, []);

  const found = monday === initial.monday ? initial : others[monday];
  return {
    view: found ?? outlineOf(initial, monday),
    isLoading: !found,
    problem: monday === initial.monday ? null : problem,
    retry: () => setAttempt((count) => count + 1),
    refresh: navigation.refresh,
  };
}
