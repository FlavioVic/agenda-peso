import type { ComponentType, ReactNode } from "react";
import type { ScreenName, ScreenProps } from "@/application/contracts";
import { PendingScreen } from "./pending-screen";

/** Onde mora cada tela. O `index.ts` da pasta exporta o componente com este nome. */
const folders: Record<ScreenName, string> = {
  BookingScreen: "booking",
  AppointmentScreen: "appointment",
  RescheduleScreen: "appointment",
  IntakeScreen: "intake",
  SignInScreen: "sign-in",
  TodayScreen: "staff/today",
  WeekScreen: "staff/agenda",
  VisitScreen: "staff/visit",
  PatientsScreen: "staff/patients",
  PatientScreen: "staff/patients",
  NoticesScreen: "staff/notices",
  SettingsScreen: "staff/settings",
};

type ScreenModule = { [Name in ScreenName]?: ComponentType<ScreenProps<Name>> };
type StaffShell = ComponentType<{ dueNotices: number; children: ReactNode }>;

const features = import.meta.glob<ScreenModule>([
  "../src/features/**/index.ts",
  "!../src/features/{shell,ui,stage,staff/shell}/index.ts",
]);
const staffShells = import.meta.glob<{ StaffShell?: StaffShell; StaffNotFound?: ComponentType }>(
  "../src/features/staff/shell/index.ts",
);

/** Tela que ainda não existe aparece como o dado que ela vai receber. Quando a pasta a exporta, ela entra sozinha. */
export async function findScreen<Name extends ScreenName>(name: Name): Promise<ComponentType<ScreenProps<Name>>> {
  const folder = folders[name];
  const feature = await features[`../src/features/${folder}/index.ts`]?.();
  return feature?.[name] ?? (({ initial }) => <PendingScreen name={name} folder={folder} initial={initial} />);
}

export async function findStaffShell(): Promise<StaffShell> {
  const [load] = Object.values(staffShells);
  return (await load?.())?.StaffShell ?? (({ children }) => children);
}

/** Endereço do painel que não existe continua dentro da moldura dele. */
export async function findStaffNotFound(): Promise<ReactNode> {
  const [load] = Object.values(staffShells);
  const NotFound = (await load?.())?.StaffNotFound;
  return NotFound && <NotFound />;
}
