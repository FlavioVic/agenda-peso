import type { ReactNode } from "react";
import type { ScreenInitials, ScreenName } from "@/application/contracts";
import { appointment, calendarText } from "@/content/appointment";
import { patient as patientWords } from "@/content/patients";
import { visit } from "@/content/visit";
import { isDue } from "@/domain/notices/queue";
import { mondayOf, slotAt } from "@/domain/scheduling/time";
import { paths } from "@/features/shell";
import { copyFileName, intakeFileName } from "@/infrastructure/pdf";
import { FileView } from "./file-view";
import { FilledPassword } from "./filled-password";
import { gateways, intakePdf, patientCopy, practice } from "./gateways";
import { Restart } from "./restart";
import { leaveTo } from "./hash-navigation";
import { findScreen, findStaffNotFound, findStaffShell } from "./screens";

interface Route {
  /** `:id` casa com um pedaço qualquer do endereço. */
  path: string;
  /** Nulo quando o endereço existe, mas o que ele pede não. */
  open(id: string): Promise<ReactNode>;
  /** O endereço é de um arquivo. */
  file?(id: string): Promise<File | null>;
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

function staffScreen<Name extends ScreenName>(
  path: string,
  name: Name,
  load: (id: string) => Promise<ScreenInitials[Name] | undefined>,
  foot: ReactNode = null,
): Route {
  const { open } = screen(path, name, load);
  return {
    path,
    async open(id) {
      const [StaffShell, notices, content] = await Promise.all([findStaffShell(), staff.notices(), open(id)]);
      return (
        <StaffShell dueNotices={notices.filter(isDue).length}>
          {content ?? (await findStaffNotFound())}
          {content && foot}
        </StaffShell>
      );
    },
  };
}

function fileRoute(path: string, title: string, file: (id: string) => Promise<File | null>): Route {
  return { path, file, open: async (id) => <FileView key={path} title={title} load={() => file(id)} /> };
}

async function calendarFile() {
  const text = await practice.calendarFile();
  return text === null ? null : new File([text], calendarText.fileName, { type: "text/calendar;charset=utf-8" });
}

async function intakeFile(id: string) {
  const pdf = await intakePdf(id);
  if (!pdf) return null;
  return new File([new Uint8Array(pdf.bytes)], intakeFileName(pdf), { type: "application/pdf" });
}

async function copyFile(id: string) {
  const copy = await patientCopy(id);
  return copy && new File([new Uint8Array(copy.bytes)], copyFileName(copy.day), { type: "application/zip" });
}

/** Os endereços do produto, depois do `#`. A ordem importa: o primeiro que casa vence. */
export const routes: Route[] = [
  screen(paths.home, "WelcomeScreen", async () => ({ hasAppointment: (await patient.appointment()) !== null })),
  screen(paths.booking, "BookingScreen", () => patient.bookingOptions()),
  screen(paths.bookReturn, "BookingScreen", async () => ({ ...(await patient.bookingOptions()), asked: "return" })),
  {
    // Certo ou errado, o caminho é o mesmo: quem diz o que há para ver é a tela da consulta.
    path: `${paths.privateLink}/:id`,
    async open(token) {
      await practice.openLink(token);
      return leaveTo(paths.appointment);
    },
  },
  screen(paths.appointment, "AppointmentScreen", () => patient.appointment()),
  screen(paths.reschedule, "RescheduleScreen", async () => {
    const [appointment, days] = await Promise.all([patient.appointment(), patient.rescheduleOptions()]);
    return appointment ? { appointment, days } : leaveTo(paths.appointment);
  }),
  fileRoute(paths.calendar, appointment.link.addToCalendar, calendarFile),
  screen(paths.intake, "IntakeScreen", async () => {
    const [appointment, intake] = await Promise.all([patient.appointment(), patient.intake()]);
    return appointment ? { appointment, intake } : leaveTo(paths.appointment);
  }),

  {
    path: paths.signIn,
    async open() {
      const Screen = await findScreen("SignInScreen");
      return (
        <FilledPassword>
          <Screen initial={{ isShared: false, isFirst: false }} />
        </FilledPassword>
      );
    },
  },
  staffScreen(paths.today, "TodayScreen", () => staff.today()),
  staffScreen(paths.week, "WeekScreen", () => staff.week(mondayOf(slotAt(new Date().toISOString()).day))),
  staffScreen(paths.visit(":id"), "VisitScreen", async (id) => (await staff.visit(id)) ?? undefined),
  fileRoute(paths.intakePdf(":id"), visit.report.pdf, intakeFile),
  staffScreen(paths.patients, "PatientsScreen", () => staff.patients("")),
  staffScreen(paths.patient(":id"), "PatientScreen", async (id) => (await staff.patient(id)) ?? undefined),
  fileRoute(paths.patientCopy(":id"), patientWords.whole.copy, copyFile),
  staffScreen(paths.notices, "NoticesScreen", async () => {
    const [notices, sending] = await Promise.all([staff.notices(), staff.sending()]);
    return { notices, sending };
  }),
  staffScreen(
    paths.settings,
    "SettingsScreen",
    async () => {
      const [settings, security] = await Promise.all([staff.settings(), staff.security()]);
      return { settings, security };
    },
    <Restart />,
  ),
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

/** Como buscar o arquivo de um endereço, ou nulo quando ele é de uma tela. */
export function findFile(address: string): (() => Promise<File | null>) | null {
  const match = matchRoute(address);
  const file = match?.route.file;
  return file ? () => file(match.id) : null;
}
