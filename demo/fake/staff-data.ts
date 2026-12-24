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

const laterAppointment: StaffAppointment = {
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
  sexAtBirth: "Feminino",
  figures: [
    { id: "weight", label: "Peso informado", value: "74,5 kg", note: null },
    { id: "bmi", label: "IMC", value: "27,4", note: "Sobrepeso" },
  ],
  alerts: [{ id: "allergy", severity: "critical", title: "Alergia a camarão", detail: "Relatou inchaço no rosto." }],
  sections: [
    { id: "goal", title: "Objetivo", rows: [{ fieldId: "goals", label: "Objetivo", value: "Ter mais energia" }] },
    { id: "health", title: "Saúde", rows: [{ fieldId: "conditions", label: "Condições", value: null }] },
  ],
  topics: [
    { text: "Como tem dormido?", open: true },
    { text: "Exames recentes", open: false },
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
      points: [{ id: "m1", day: "2027-02-10", value: 75.2 }],
    },
  ],
};

export const notices: NoticeView[] = [
  {
    id: "n1",
    kind: "intake_pending",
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
      network: "203.0.113.0/24",
      startedAt: "2027-03-15T10:30:00.000Z",
      expiresAt: "2027-03-15T22:30:00.000Z",
      current: true,
    },
  ],
};
