"use client";

import { useState } from "react";
import type { IntakeState, PatientAppointment, ScreenProps } from "@/application/contracts";
import { Stage } from "@/features/stage";
import { Screen } from "@/features/ui";
import { placeId } from "./flow";
import { Gate } from "./gate";
import { questionView, useTouch } from "./question-view";
import { nextStage, stageFor } from "./scenes";
import { reviewView } from "./review-view";
import { type Closed, useIntake } from "./use-intake";
import { consentView, doneView } from "./views";

/** As perguntas de antes da consulta: o aceite, uma pergunta por vez em cima da mesa, e o fim. */
export function IntakeScreen({ initial }: ScreenProps<"IntakeScreen">) {
  const { appointment } = initial;
  const [opened, setOpened] = useState(initial.intake);
  const close = (error: Closed) => setOpened({ ok: false, error });
  return opened.ok ? (
    <Conversation appointment={appointment} start={opened.value} onClosed={close} />
  ) : (
    <Gate
      appointment={appointment}
      reason={opened.error}
      onOpen={(value) => setOpened({ ok: true, value })}
      onClosed={close}
    />
  );
}

interface ConversationProps {
  appointment: PatientAppointment;
  start: IntakeState;
  onClosed: (reason: Closed) => void;
}

function Conversation({ appointment, start, onClosed }: ConversationProps) {
  const intake = useIntake({ appointment, start, onClosed });
  const isTouch = useTouch();
  const { place, direction, answers, meal } = intake;
  const options = { intake, appointment };
  const view =
    place.view === "question"
      ? questionView(options, place, isTouch)
      : place.view === "consent"
        ? consentView(options, start.responsible)
        : place.view === "review"
          ? reviewView(options)
          : doneView(options);
  const table = { answers, meal: meal ?? "morning", visitStart: appointment.start } as const;
  return (
    <Stage state={{ ...stageFor(place, table), direction }} next={nextStage(place, table, intake.context)}>
      <Screen isRoomy id={placeId(place)} direction={direction} {...view} />
    </Stage>
  );
}
