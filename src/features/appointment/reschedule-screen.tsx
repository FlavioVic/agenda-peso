"use client";

import type { ScreenProps } from "@/application/contracts";
import { useNow } from "@/features/shell";
import { Stage, type StageState } from "@/features/stage";
import { Screen } from "@/features/ui";
import { movedView, rescheduleView } from "./reschedule-view";
import { type Reschedule, useReschedule } from "./use-reschedule";

/** Trocar a hora: a sombra do peso sai da hora de agora e gira até a nova. Confirmou, o peso assenta nela. */
export function RescheduleScreen({ initial }: ScreenProps<"RescheduleScreen">) {
  const now = useNow();
  const reschedule = useReschedule(initial);
  const { moved } = reschedule;
  return (
    <Stage state={stageOf(reschedule)} next={nextStage(reschedule)}>
      <Screen
        // O mesmo nome da tela que vem depois: o foco já está no título dela, e não salta outra vez.
        id={moved ? "appointment/visit" : "appointment/reschedule"}
        {...(moved ? movedView(moved, now) : rescheduleView(reschedule))}
      />
    </Stage>
  );
}

const stageOf = ({ moved, choice, appointment }: Reschedule): StageState =>
  moved
    ? { scene: "booked", minutes: moved.start, play: "settle" }
    : { scene: "booking", minutes: choice.start ?? appointment.start };

const nextStage = ({ choice, appointment }: Reschedule): StageState => ({
  scene: "booked",
  minutes: choice.start ?? appointment.start,
});
