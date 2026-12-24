import type { StaffGateway } from "@/application/contracts";
import { ok } from "@/domain/result";
import {
  agenda,
  appointment,
  laterAppointment,
  notices,
  patient,
  report,
  returnVisit,
  security,
  settings,
  unresolvedAppointment,
  visit,
} from "./staff-data";

const [monday, ...restOfWeek] = agenda;

/** Resposta fixa para cada método. `replies` troca as que um laboratório quiser mostrar diferentes. */
export function createFakeStaffGateway(replies: Partial<StaffGateway> = {}): StaffGateway {
  return {
    signIn: async () => ok("signed_in"),
    signOut: async () => {},
    today: async () => ({
      ...monday!,
      next: {
        appointment,
        age: report.age,
        goal: "Ter mais disposição",
        alerts: report.alerts,
        alertCount: report.alerts.length,
        alertsFrom: null,
        lastNote: null,
      },
      dueNotices: notices.length,
      unresolved: [unresolvedAppointment],
      news: [{ id: "c1", at: "2027-03-15T10:00:00.000Z", change: "rescheduled", appointment: laterAppointment }],
    }),
    week: async (day) => ({
      monday: day,
      days: [monday!, ...restOfWeek],
      durations: { first: 60, return: 30 },
      bufferMinutes: 10,
    }),
    visit: async (id) => (id === laterAppointment.id ? returnVisit : visit),
    freeSlots: async ({ from }) => [{ day: from, starts: [480, 540, 900] }],
    createAppointment: async () => ok({ id: "a3", privateLink: new URL("#/c/exemplo", window.location.href).href }),
    reschedule: async () => ok(null),
    setStatus: async () => ok(null),
    renewPrivateLink: async () => new URL("#/c/outro", window.location.href).href,
    previewBlock: async () => [appointment],
    createBlock: async () => ok({ id: "b2" }),
    removeBlock: async () => {},
    settings: async () => settings,
    previewSettings: async () => [],
    saveSettings: async () => ok(null),
    patients: async () => [
      { ...appointment.patient, next: { appointmentId: "a1", day: "2027-03-15", start: 630 }, lastVisit: null },
    ],
    patient: async () => patient,
    updatePatient: async () => ok(null),
    addMeasurements: async () => ok(null),
    removeMeasurement: async () => ok(null),
    saveNote: async (_id, { revision }) => ok({ revision: revision + 1 }),
    intakePdfHref: async () => "data:application/pdf,",
    notices: async () => notices,
    prepareMessage: async () =>
      ok({ noticeId: "n1", whatsappUrl: "https://wa.me/5511900000002?text=Oi%2C%20Caio", text: "Oi, Caio" }),
    markNotice: async () => {},
    security: async () => security,
    beginTotp: async () => ({ secret: "JBSWY3DPEHPK3PXP", otpauthUrl: "otpauth://totp/Agenda%20Peso?secret=JBSWY3DP" }),
    confirmTotp: async () => ok({ recoveryCodes: ["ABCDE23456"] }),
    disableTotp: async () => ok(null),
    endSession: async () => {},
    endOtherSessions: async () => {},
    changePassword: async () => ok(null),
    recentAccess: async () => [
      {
        id: "l1",
        at: "2027-03-15T11:00:00.000Z",
        actor: "professional",
        action: "intake_read",
        outcome: "ok",
        intakeVersion: 1,
        device: "Safari no iPhone",
        appointment: { id: "a1", patientName: "Helena Prado" },
      },
    ],
    ...replies,
  };
}
