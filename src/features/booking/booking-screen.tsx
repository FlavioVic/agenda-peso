"use client";

import type { ScreenProps } from "@/application/contracts";
import { Stage, type StageState } from "@/features/stage";
import { Screen } from "@/features/ui";
import { bookedView } from "./booked-view";
import { lightOf } from "./choice";
import { personView } from "./person-view";
import { privacyView } from "./privacy-view";
import { timeView } from "./time-view";
import { type Booking, useBooking } from "./use-booking";

/** A primeira tela do produto: escolher uma hora anda com o sol, e em dois passos a consulta está marcada. */
export function BookingScreen({ initial }: ScreenProps<"BookingScreen">) {
  const booking = useBooking(initial);
  const { step, direction, booked } = booking;
  return (
    <Stage state={{ ...stageFor(booking), direction }} next={nextStage(booking)}>
      <Screen
        id={`booking/${step}`}
        direction={direction}
        {...(booked
          ? bookedView(booking, booked)
          : { time: timeView, person: personView, privacy: privacyView, booked: timeView }[step](booking))}
      />
    </Stage>
  );
}

function stageFor({ booked, choice, offer, taken }: Booking): StageState {
  if (booked) return { scene: "booked", minutes: booked.start, play: "settle" };
  return { scene: "booking", minutes: lightOf(choice, offer, taken) };
}

const nextStage = ({ step, choice }: Booking): StageState | undefined =>
  step !== "time" && choice.start !== null ? { scene: "booked", minutes: choice.start } : undefined;
