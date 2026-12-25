"use client";

import { useState } from "react";
import type { DayAgenda, Slot, StaffAppointment, WeekView } from "@/application/contracts";
import { overlaps } from "@/domain/scheduling/periods";
import type { Block } from "@/domain/scheduling/types";
import { BlockPanel } from "./block-panel";
import { FitInPanel } from "./fit-in-panel";
import { NewBlockPanel } from "./new-block-panel";
import type { MoveForm } from "./use-move";
import type { FitInForm } from "./use-fit-in";
import type { NewBlockForm } from "./use-new-block";
import type { Open } from "./use-place";
import { VisitPanel } from "./visit-panel";

interface OpenPanelProps {
  open: Open;
  view: WeekView;
  days: DayAgenda[];
  now: Slot;
  made: Block | null;
  fitIn: FitInForm;
  newBlock: NewBlockForm;
  moving: MoveForm;
  onShow: (open: Open) => void;
  onSlot: (change: Partial<Extract<Open, { name: "fitIn" }>>) => void;
  onChange: () => void;
  onClose: () => void;
}

/** Qual dos quatro painéis, com o que ele precisa da semana. */
export function OpenPanel(props: OpenPanelProps) {
  const { open, view, days, now, made, fitIn, newBlock, moving, onShow, onSlot, onChange, onClose } = props;
  switch (open.name) {
    case "fitIn":
      return (
        <FitInPanel
          form={fitIn}
          slot={open}
          days={days}
          today={now}
          bufferMinutes={view.bufferMinutes}
          onSlot={onSlot}
          onSent={onChange}
          onClose={onClose}
        />
      );
    case "visit":
      return <FoundVisit key={open.id} id={open.id} view={view} move={moving} onChange={onChange} onClose={onClose} />;
    case "newBlock":
      return (
        <NewBlockPanel form={newBlock} now={now} today={days.find(({ day }) => day === now.day)} onClose={onClose} />
      );
    case "block": {
      const { id, day } = open;
      const block = view.days.flatMap(({ blocks }) => blocks).find((option) => option.id === id) ?? made;
      if (block?.id !== id) return null;
      const start = Math.max(block.start, days.find((agenda) => agenda.day === day)?.hours[0]?.start ?? 0);
      return (
        <BlockPanel
          key={id}
          block={block}
          day={day}
          isNew={made?.id === id}
          onFitIn={day < now.day ? null : () => onShow({ name: "fitIn", day, start, isPicking: true })}
          onChange={onChange}
          onClose={onClose}
        />
      );
    }
  }
}

interface FoundVisitProps {
  id: string;
  view: WeekView;
  move: MoveForm;
  onChange: () => void;
  onClose: () => void;
}

/** Remarcada para outra semana, a consulta sai da que está à vista, e o painel continua com ela. */
function FoundVisit({ id, view: { days, bufferMinutes }, ...props }: FoundVisitProps) {
  const agenda = days.find(({ items }) => items.some((item) => item.id === id));
  const found = agenda?.items.find((item) => item.id === id) ?? null;
  const [known, setKnown] = useState<StaffAppointment | null>(found);
  if (found && found !== known) setKnown(found);
  const appointment = found ?? known;
  if (!appointment) return null;
  const isBlocked = Boolean(found && agenda?.blocks.some((block) => overlaps(block, found)));
  return <VisitPanel appointment={appointment} isBlocked={isBlocked} bufferMinutes={bufferMinutes} {...props} />;
}
