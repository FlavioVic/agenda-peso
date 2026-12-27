"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { BlockInput, Day, ScreenProps, Slot } from "@/application/contracts";
import { agenda as words } from "@/content/agenda";
import { system } from "@/content/system";
import { addDays, daysBetween, mondayOf, slotAt } from "@/domain/scheduling/time";
import type { Block } from "@/domain/scheduling/types";
import { useNow } from "@/features/shell";
import { Page } from "@/features/staff/shell";
import { Button } from "@/features/ui";
import { blockKey, focusCell, visitKey } from "./cell-keys";
import { called } from "./called";
import { DayPages } from "./day-pages";
import { OpenPanel } from "./open-panel";
import { useFitIn } from "./use-fit-in";
import { useMove } from "./use-move";
import { useNewBlock } from "./use-new-block";
import { type Open, usePlace } from "./use-place";
import { useWeek } from "./use-week";
import { Turns } from "./turns";
import { type WeekActions, WeekGrid } from "./week-grid";
import styles from "./week-screen.module.css";
import { firstOpening, shapeOf } from "./week-shape";
import { WeekStrip } from "./week-strip";

/** A semana inteira numa tela: ver, encaixar, remarcar e bloquear sem sair dela. */
export function WeekScreen({ initial }: ScreenProps<"WeekScreen">) {
  const now = slotAt(useNow());
  const { place, move, arrive, close } = usePlace({ monday: initial.monday, day: now.day });
  const { monday, open } = place;
  const { view, isLoading, problem, retry, refresh } = useWeek(initial, monday);
  /** O bloqueio que acabou de nascer pode ser de uma semana que não está à vista. */
  const [made, setMade] = useState<Block | null>(null);

  const today = view.days.find(({ day }) => day === now.day);
  const slot = open?.name === "fitIn" ? open : null;
  const fitIn = useFitIn(view, slot, refresh);
  const target = useMove(view, now.day, refresh);
  const moving = {
    ...target,
    // A semana à vista acompanha a hora nova: o destino nunca está fora da tela.
    choose: (chosen: Slot) => {
      target.choose(chosen);
      move({ monday: mondayOf(chosen.day), day: chosen.day });
    },
  };
  const newBlock = useNewBlock({
    isOpen: open?.name === "newBlock",
    now,
    today,
    onMade: (id: string, { keepAppointments: _, ...block }: BlockInput) => {
      setMade({ id, ...block, source: "manual" });
      const isElsewhere = mondayOf(block.fromDay) !== monday;
      move({
        open: { name: "block", id, day: block.fromDay },
        ...(isElsewhere && { monday: mondayOf(block.fromDay) }),
        day: block.fromDay,
      });
      newBlock.reset();
      refresh();
    },
  });

  const sketch = fitIn.sketch ?? moving.sketch ?? newBlock.sketch;
  const shape = shapeOf(view, sketch?.type === "visit" ? sketch : null);
  const { days } = shape;
  const shown = days.find(({ day }) => day === place.day) ?? days[0]!;
  const opened =
    open?.name === "visit" ? visitKey(open.id) : open?.name === "block" ? blockKey(open.id, open.day) : null;

  // Quem fechou volta para onde estava. A peça pode ter mudado de lugar, e o nome dela continua o mesmo.
  const leftFrom = useRef<HTMLElement | null>(null);
  const leftCell = useRef<string | null>(null);
  const wasOpen = useRef(false);
  const leave = useEffectEvent(() => {
    // O vazio que se tocou pode ter virado a consulta que acabou de nascer.
    const back = fitIn.made ? visitKey(fitIn.made.id) : leftCell.current;
    if (!focusCell(back)) leftFrom.current?.focus({ preventScroll: true });
    fitIn.reset();
    moving.forget();
  });
  useEffect(() => {
    if (wasOpen.current && !open) leave();
    wasOpen.current = open !== null;
  }, [open]);

  const show = (next: Open) => {
    if (!open) {
      leftFrom.current = document.activeElement as HTMLElement | null;
      leftCell.current = leftFrom.current?.dataset.cell ?? null;
    }
    if (next.name === "fitIn" && fitIn.made) fitIn.reset();
    if (next.name !== "visit" || (open?.name === "visit" && open.id !== next.id)) moving.forget();
    move({ open: next, ...("day" in next && { day: next.day }) });
  };
  const actions: WeekActions = {
    // Remarcando, o vazio é o destino, e não um encaixe.
    onEmpty: (chosen: Slot) => (moving.moving ? moving.choose(chosen) : show({ name: "fitIn", ...chosen })),
    onVisit: (id) => show({ name: "visit", id }),
    onBlock: (id, day) => show({ name: "block", id, day }),
  };
  const blankFitIn = () => {
    const opening = firstOpening(days, now, view.durations.return);
    const day = shown.day < now.day ? now.day : shown.day;
    return { name: "fitIn", ...(opening ?? { day, start: null }), isPicking: true } as const;
  };
  const answerCall = useEffectEvent(() => {
    const known = called.take();
    if (!known) return;
    fitIn.write({ known });
    arrive(blankFitIn());
  });
  useEffect(() => {
    // Depois da primeira pintura, como o que o histórico guardou.
    const opened = requestAnimationFrame(() => answerCall());
    return () => cancelAnimationFrame(opened);
  }, []);
  /** No celular, trocar de dia no alto leva junto o encaixe que se está escrevendo. */
  const goTo = (day: Day) => move({ day, ...(slot && day >= now.day && { open: { ...slot, day } }) });
  const turn = (to: Day) => {
    const distance = daysBetween(monday, to);
    const isBack = to === initial.monday;
    move({
      monday: to,
      day: isBack ? now.day : addDays(shown.day, distance),
      // A hora que se está encaixando anda junto: "a mesma, na outra semana".
      ...(slot && { open: { ...slot, day: addDays(slot.day, distance) } }),
    });
  };

  return (
    <Page
      id="week"
      title={words.range(days[0]!.day, days.at(-1)!.day)}
      actions={
        <>
          <Turns monday={monday} current={mondayOf(now.day)} onTurn={turn} />
          <div className={styles.pair}>
            <Button look="quiet" onClick={() => show(blankFitIn())}>
              {words.fitIn.open}
            </Button>
            <Button look="quiet" onClick={() => show({ name: "newBlock" })}>
              {words.block.open}
            </Button>
          </div>
        </>
      }
    >
      {problem && (
        <p role="alert" className={styles.problem}>
          {problem}{" "}
          <Button look="quiet" onClick={retry}>
            {system.retry}
          </Button>
        </p>
      )}
      <div className={styles.table} data-open={open !== null || undefined}>
        <div className={styles.strip}>
          <WeekStrip shape={shape} day={shown.day} now={now} sketch={sketch} onDay={goTo} />
        </div>
        <div className={styles.pages}>
          <DayPages
            days={days}
            day={shown.day}
            now={now}
            isAside={open !== null}
            isLoading={isLoading}
            onDay={(day) => move({ day })}
            {...actions}
          />
        </div>
        <div className={styles.grid}>
          <WeekGrid
            shape={shape}
            now={now}
            duration={moving.moving ? moving.moving.end - moving.moving.start : view.durations.return}
            opened={opened}
            sketch={sketch}
            isLoading={isLoading}
            {...actions}
          />
        </div>
        {open && (
          <div className={styles.panel}>
            <OpenPanel
              open={open}
              view={view}
              days={days}
              now={now}
              made={made}
              fitIn={fitIn}
              newBlock={newBlock}
              moving={moving}
              onShow={show}
              onSlot={(change) =>
                slot && move({ open: { ...slot, ...change }, ...(change.day && { day: change.day }) })
              }
              onChange={refresh}
              onClose={close}
            />
          </div>
        )}
      </div>
    </Page>
  );
}
