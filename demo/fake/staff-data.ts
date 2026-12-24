import type {
  DayAgenda,
  IntakeReport,
  NoticeView,
  PatientView,
  SecurityView,
  SettingsView,
  StaffAppointment,
  VisitView,
} from "@/application/contracts";

export const appointment: StaffAppointment = {
  id: "a1",
  patient: { id: "p1", name: "Helena Prado", phone: "11900000001" },
  kind: "first",
  mode: "in_person",
  day: "2027-03-15",
  start: 630,
  end: 690,
  status: "confirmed",
  intake: "sent",
  meetingUrl: null,
};

export const unresolvedAppointment: StaffAppointment = {
  ...appointment,
  id: "a0",
  patient: { id: "p3", name: "Rui Tavares", phone: "11900000003" },
  day: "2027-03-12",
};

export const laterAppointment: StaffAppointment = {
  ...appointment,
  id: "a2",
  patient: { id: "p2", name: "Caio Menezes", phone: "11900000002" },
  kind: "return",
  mode: "online",
  start: 840,
  end: 870,
  intake: "not_started",
  meetingUrl: "https://chamada.exemplo.com.br/sala",
};

export const report: IntakeReport = {
  version: 1,
  submittedAt: "2027-03-12T12:00:00.000Z",
  age: 34,
  guardianName: null,
  sexAtBirth: "Feminino",
  figures: [
    { id: "weight", label: "Peso informado", value: "74,5 kg", note: null },
    { id: "bmi", label: "IMC", value: "27,4", note: "Sobrepeso" },
  ],
  alerts: [{ id: "allergy", severity: "critical", title: "Alergia a camarão", detail: "Relatou inchaço no rosto." }],
  sections: [
    {
      id: "goal",
      title: "Objetivo",
      rows: [{ fieldId: "goals", label: "Objetivo", value: "Ter mais disposição" }],
      unanswered: [],
    },
    {
      id: "health",
      title: "Saúde",
      rows: [{ fieldId: "conditions", label: "Condições", value: null }],
      unanswered: [],
    },
    { id: "routine", title: "Rotina", rows: [], unanswered: ["Sono"] },
  ],
  topics: [
    { id: "sleep", text: "Como tem dormido?", raised: true },
    { id: "exams", text: "Exames recentes", raised: false },
  ],
  changes: [],
};

const hours = [
  { start: 480, end: 720 },
  { start: 780, end: 1080 },
];

export const agenda: DayAgenda[] = [
  { day: "2027-03-15", hours, items: [appointment, laterAppointment], blocks: [] },
  {
    day: "2027-03-16",
    hours,
    items: [],
    blocks: [
      {
        id: "b1",
        fromDay: "2027-03-16",
        toDay: "2027-03-16",
        start: 780,
        end: 900,
        reason: "Curso",
        source: "manual",
      },
    ],
  },
  { day: "2027-03-17", hours, items: [], blocks: [] },
  { day: "2027-03-18", hours, items: [], blocks: [] },
  { day: "2027-03-19", hours, items: [], blocks: [] },
  { day: "2027-03-20", hours: [], items: [], blocks: [] },
  { day: "2027-03-21", hours: [], items: [], blocks: [] },
];

export const visit: VisitView = {
  appointment,
  report,
  olderReports: [],
  note: { text: "", revision: 0, savedAt: null },
  previous: null,
  lastIntake: null,
  answersLocked: false,
};

/** Retorno sem anamnese própria: a atenção vem da última que a pessoa enviou. */
export const returnVisit: VisitView = {
  appointment: laterAppointment,
  report: null,
  olderReports: [],
  note: { text: "", revision: 0, savedAt: null },
  previous: {
    appointmentId: "a4",
    day: "2027-01-12",
    note: "Combinamos café da manhã antes do trabalho.",
    measures: [{ measureId: "weight", value: 81.3 }],
  },
  lastIntake: { day: "2027-01-12", report },
  answersLocked: false,
};

export const patient: PatientView = {
  ...appointment.patient,
  next: appointment,
  visits: [],
  changes: [],
  measures: [
    {
      id: "weight",
      label: "Peso",
      unit: "kg",
      decimals: 1,
      min: 25,
      max: 400,
      points: [{ id: "m1", day: "2027-02-10", value: 75.2, method: "Bioimpedância" }],
    },
  ],
  samePhone: [{ id: "p4", name: "Lia Prado" }],
};

export const notices: NoticeView[] = [
  {
    id: "n1",
    kind: "reminder",
    urgency: "today",
    dueAt: "2027-03-15T11:00:00.000Z",
    status: "pending",
    appointment: laterAppointment,
  },
];

export const settings: SettingsView = {
  rules: {
    weekHours: [[], hours, hours, hours, hours, hours, []],
    kinds: {
      first: { durationMinutes: 60, modes: ["in_person", "online"] },
      return: { durationMinutes: 30, modes: ["in_person", "online"] },
    },
    bufferMinutes: 10,
    noticeMinutes: 120,
    changeNoticeMinutes: 1440,
    horizonDays: 60,
    closesOnHolidays: true,
  },
  practice: {
    professionalName: "Marina Lopes",
    professionalCrn: "CRN-3 00000",
    privacyContact: "privacidade@exemplo.com.br",
    city: "São Paulo",
    address: "Rua das Acácias, 120, sala 4",
    meetingUrl: "https://chamada.exemplo.com.br/sala",
    phone: "11900000000",
  },
};

export const security: SecurityView = {
  totpEnabled: false,
  sessions: [
    {
      id: "s1",
      device: "Chrome no Windows",
      startedAt: "2027-03-15T10:30:00.000Z",
      expiresAt: "2027-03-15T22:30:00.000Z",
      current: true,
    },
  ],
};
