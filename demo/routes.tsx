import type { ReactNode } from "react";
import type { ScreenInitials, ScreenName } from "@/application/contracts";
import { paths } from "@/features/shell";
import { gateways } from "./gateways";
import { FileLink, Redirect } from "./plain-views";
import { findScreen, findStaffShell } from "./screens";

interface Route {
  /** `:id` casa com um pedaço qualquer do endereço. */
  path: string;
  /** Nulo quando o endereço existe, mas o que ele pede não. */
  open(id: string): Promise<ReactNode>;
}

const { patient, staff } = gateways;

function screen<Name extends ScreenName>(
  path: string,
  name: Name,
  load: (id: string) => Promise<ScreenInitials[Name] | undefined>,
): Route {
  return {
    path,
    async open(id) {
      const [Screen, initial] = await Promise.all([findScreen(name), load(id)]);
      return initial === undefined ? null : <Screen key={`${name}/${id}`} initial={initial} />;
    },
  };
}

function staffScreen<Name extends ScreenName>(...args: Parameters<typeof screen<Name>>): Route {
  const { path, open } = screen(...args);
  return {
    path,
    async open(id) {
      const [StaffShell, notices, content] = await Promise.all([findStaffShell(), staff.notices(), open(id)]);
      const dueNotices = notices.filter(({ urgency }) => urgency !== "later").length;
      return content && <StaffShell dueNotices={dueNotices}>{content}</StaffShell>;
    },
  };
}

/** Os endereços do produto, depois do `#`. A ordem importa: o primeiro que casa vence. */
export const routes: Route[] = [
  screen(paths.booking, "BookingScreen", () => patient.bookingOptions()),
  { path: `${paths.privateLink}/:id`, open: async () => <Redirect to={paths.appointment} /> },
  screen(paths.appointment, "AppointmentScreen", () => patient.appointment()),
  screen(paths.reschedule, "RescheduleScreen", async () => {
    const [appointment, days] = await Promise.all([patient.appointment(), patient.rescheduleOptions()]);
    return appointment ? { appointment, days } : undefined;
  }),
  { path: paths.calendar, open: async () => <FileLink href={await patient.calendarHref()} name="consulta.ics" /> },
  screen(paths.intake, "IntakeScreen", async () => {
    const [appointment, intake] = await Promise.all([patient.appointment(), patient.intake()]);
    return appointment ? { appointment, intake } : undefined;
  }),

  screen(paths.signIn, "SignInScreen", async () => null),
  staffScreen(paths.today, "TodayScreen", () => staff.today()),
  staffScreen(paths.week, "WeekScreen", () => staff.week("2027-03-15")),
  staffScreen(paths.visit(":id"), "VisitScreen", async (id) => (await staff.visit(id)) ?? undefined),
  {
    path: paths.intakePdf(":id"),
    open: async (id) => <FileLink href={await staff.intakePdfHref(id)} name="anamnese.pdf" />,
  },
  staffScreen(paths.patients, "PatientsScreen", () => staff.patients("")),
  staffScreen(paths.patient(":id"), "PatientScreen", async (id) => (await staff.patient(id)) ?? undefined),
  staffScreen(paths.notices, "NoticesScreen", () => staff.notices()),
  staffScreen(paths.settings, "SettingsScreen", async () => {
    const [settings, security] = await Promise.all([staff.settings(), staff.security()]);
    return { settings, security };
  }),
];

/** Acha a rota de um endereço e o pedaço que casou com `:id`. */
export function matchRoute(address: string): { route: Route; id: string } | null {
  const [path = "/"] = address.split("?");
  for (const route of routes) {
    const match = new RegExp(`^${route.path.replace(":id", "([^/]+)")}$`).exec(path);
    if (match) return { route, id: decodeURIComponent(match[1] ?? "") };
  }
  return null;
}
