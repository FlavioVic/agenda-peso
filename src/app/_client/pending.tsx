"use client";

import type { ReactNode } from "react";
import type { ScreenProps } from "@/application/contracts";
import { agenda } from "@/content/agenda";
import { appointment as visitWords } from "@/content/appointment";
import { notices } from "@/content/notices";
import { patients } from "@/content/patients";
import { settings } from "@/content/settings";
import { paths } from "@/features/shell";
import { Stage } from "@/features/stage";
import { Page } from "@/features/staff/shell";
import { ButtonLink, Screen } from "@/features/ui";

/*
 * Lugar das telas que ainda não chegaram, com o nome e as props de cada uma. Quando a pasta de verdade exportar a sua, a
 * página troca o endereço do import e a linha daqui sai.
 */

const onTable = (id: string, title: string, action?: ReactNode) => (
  <Stage state={{ scene: "booking", minutes: 540 }}>
    <Screen id={id} title={title} action={action} />
  </Stage>
);
const onPanel = (id: string, title: string) => (
  <Page id={id} title={title}>
    {null}
  </Page>
);

export const AppointmentScreen = ({ initial }: ScreenProps<"AppointmentScreen">) =>
  initial
    ? onTable(
        "appointment",
        visitWords.when(initial),
        <ButtonLink wide to={paths.intake}>
          {visitWords.answers.start}
        </ButtonLink>,
      )
    : onTable("appointment", visitWords.noLink.title);
export const RescheduleScreen = (_: ScreenProps<"RescheduleScreen">) =>
  onTable("reschedule", visitWords.reschedule.title);
export const WeekScreen = (_: ScreenProps<"WeekScreen">) => onPanel("week", agenda.title);
export const PatientsScreen = (_: ScreenProps<"PatientsScreen">) => onPanel("patients", patients.title);
export const PatientScreen = ({ initial }: ScreenProps<"PatientScreen">) => onPanel("patient", initial.name);
export const NoticesScreen = (_: ScreenProps<"NoticesScreen">) => onPanel("notices", notices.title);
export const SettingsScreen = (_: ScreenProps<"SettingsScreen">) => onPanel("settings", settings.title);
