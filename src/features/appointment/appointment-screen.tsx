"use client";

import type { ScreenProps } from "@/application/contracts";
import { Stage, type StageState } from "@/features/stage";
import { HomeLink, Screen } from "@/features/ui";
import { agreedView } from "./agreed-view";
import { stageFor } from "./moment";
import { noLinkView, overView } from "./over-view";
import type { ScreenView } from "./screen-view";
import { unlockView } from "./unlock-view";
import { useAppointment, type Visit } from "./use-appointment";
import { usePracticePhone } from "./use-practice-phone";
import { visitView } from "./visit-view";

/** A noite de quem abriu sem link: há mesa e agenda, e nenhuma hora marcada nela. */
const NOTHING_BOOKED: StageState = { scene: "booking", minutes: 20 * 60 };

/** O que se abre pelo link do WhatsApp: ver, mudar, cancelar, responder e guardar, sem senha. */
export function AppointmentScreen({ initial }: ScreenProps<"AppointmentScreen">) {
  const visit = useAppointment(initial);
  const practicePhone = usePracticePhone(visit.appointment === null);
  const { appointment, moment, steps } = visit;
  const { id, view } = shown(visit, practicePhone);
  return (
    <Stage state={appointment && moment ? stageFor(appointment, moment) : NOTHING_BOOKED}>
      <Screen id={`appointment/${id}`} direction={steps.direction} exit={<HomeLink />} {...view} />
    </Stage>
  );
}

function shown(visit: Visit, practicePhone: string | null): { id: string; view: ScreenView } {
  const { appointment, moment, steps, status } = visit;
  if (!appointment || !moment) return { id: "no-link", view: noLinkView(practicePhone) };
  const { agreement } = appointment;
  const canUnlock = moment.name === "coming" || agreement?.items === null;
  if (canUnlock && steps.step === "unlock") return { id: "unlock", view: unlockView(visit, appointment) };
  if (moment.name === "past" && agreement) return { id: "agreed", view: agreedView(visit, appointment, agreement) };
  if (moment.name !== "coming") return { id: moment.name, view: overView(appointment, moment.name, status) };
  return { id: "visit", view: visitView(visit, appointment, moment) };
}
