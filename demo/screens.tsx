import type { ComponentType, ReactNode } from "react";
import type { ScreenName, ScreenProps } from "@/application/contracts";

/** Onde mora cada tela. O `index.ts` da pasta exporta o componente com este nome. */
const folders: Record<ScreenName, string> = {
  WelcomeScreen: "welcome",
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
  ConnectScreen: "staff/connect",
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

export async function findScreen<Name extends ScreenName>(name: Name): Promise<ComponentType<ScreenProps<Name>>> {
  const feature = await features[`../src/features/${folders[name]}/index.ts`]?.();
  const Screen = feature?.[name];
  if (!Screen) throw new Error(`Falta exportar ${name} em src/features/${folders[name]}/index.ts.`);
  return Screen;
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
