import { DEMO_ACCESS } from "@/fixtures";
import { sentAnswers } from "@/fixtures/answers";
import { addMinutes, instantOf, slotAt } from "@/domain/scheduling/time";
import type { Mode, PatientAppointment, Slot, VisitKind } from "@/application/contracts";
import { createPractice, type Practice } from "../practice";

const HOUR = 60;
const DAY = 24 * HOUR;
const PATIENT = { name: "Ana Souza", phone: "11912345678" };

/** O consultório inteiro com um relógio que anda à mão: cada situação acontece de verdade, pelos casos de uso. */
function open() {
  let ahead = 0;
  const read = () => Date.now() + ahead;
  const clock = { now: () => new Date(read()).toISOString() };
  const address = (path: string) => `${window.location.origin}/#${path}`;
  const practice = createPractice({ storage: null, clock, address, version: "lab" });
  /** Leva o relógio para antes ou depois do começo da consulta. */
  const goTo = ({ day, start }: Slot, minutes: number) => {
    ahead = Date.parse(addMinutes(instantOf({ day, start }), minutes)) - Date.now();
  };
  return { practice, read, goTo };
}
type Lab = ReturnType<typeof open>;

async function book({ practice }: Lab, wish: { kind?: VisitKind; mode?: Mode; near?: number } = {}) {
  const { kind = "first", mode = "in_person", near = 15 * HOUR + 30 } = wish;
  const { patient } = practice.gateways;
  const { kinds } = await patient.bookingOptions();
  // O quarto dia livre: longe o bastante do prazo, e com dias antes e depois para onde mudar.
  const { day, starts } = kinds.find((option) => option.kind === kind)!.days[3]!;
  const start = [...starts].sort((a, b) => Math.abs(a - near) - Math.abs(b - near))[0]!;
  const booked = await patient.book({ day, start, kind, mode, ...PATIENT, idempotencyKey: crypto.randomUUID() });
  if (!booked.ok) throw new Error(booked.error);
  return booked.value;
}

async function answer({ practice, read }: Lab, howMuch: "some" | "enough" | "sent") {
  const { patient } = practice.gateways;
  const opened = await patient.intake();
  if (!opened.ok) throw new Error(opened.error);
  await patient.acceptConsent(opened.value.consent.version);
  const today = slotAt(new Date(read()).toISOString()).day;
  const whole = sentAnswers(today).taina![0]!;
  const answers = howMuch === "some" ? { goals: ["energy"] } : whole;
  const saved = await patient.saveDraft({ answers, screenId: "obstacles", revision: opened.value.revision });
  if (!saved.ok) throw new Error(saved.error);
  if (howMuch === "sent") await patient.submitIntake({ answers, revision: saved.value.revision });
}

async function byPractice(
  { practice }: Lab,
  { day }: PatientAppointment,
  status: "cancelled" | "no_show" | "completed",
) {
  const { staff } = practice.gateways;
  // O relógio andou dias, e a sessão de quando o consultório abriu já venceu.
  await staff.signIn({ password: DEMO_ACCESS.staff.password, trustDevice: true });
  const { items } = await staff.today(day);
  const { id } = items.find(({ patient }) => patient.name === PATIENT.name)!;
  const changed = await staff.setStatus(id, status);
  if (!changed.ok) throw new Error(changed.error);
}

const before = (minutes: number) => -minutes;

export const SITUATIONS = {
  futura: async (lab) => void (await book(lab)),
  manha: async (lab) => void (await book(lab, { near: 8 * HOUR })),
  "pela-metade": async (lab) => {
    await book(lab);
    await answer(lab, "some");
  },
  "da-para-mandar": async (lab) => {
    await book(lab);
    await answer(lab, "enough");
  },
  respondida: async (lab) => {
    await book(lab);
    await answer(lab, "sent");
  },
  retorno: async (lab) => void (await book(lab, { kind: "return" })),
  "on-line": async (lab) => void (await book(lab, { mode: "online" })),
  "prazo-chegando": async (lab) => lab.goTo(await book(lab), before(DAY + 5 * HOUR)),
  perto: async (lab) => lab.goTo(await book(lab), before(20 * HOUR)),
  "daqui-a-pouco": async (lab) => lab.goTo(await book(lab), before(40)),
  "vai-abrir": async (lab) => lab.goTo(await book(lab, { mode: "online" }), before(16)),
  chamada: async (lab) => lab.goTo(await book(lab, { mode: "online" }), before(10)),
  agora: async (lab) => lab.goTo(await book(lab), 5),
  "cancelada-por-ela": async (lab) => {
    await book(lab);
    await lab.practice.gateways.patient.cancel();
  },
  "cancelada-pelo-consultorio": async (lab) => byPractice(lab, await book(lab), "cancelled"),
  passou: async (lab) => lab.goTo(await book(lab), 3 * HOUR),
  atendida: async (lab) => {
    const visit = await book(lab);
    lab.goTo(visit, 10);
    await byPractice(lab, visit, "completed");
    lab.goTo(visit, 3 * HOUR);
  },
  faltou: async (lab) => {
    const visit = await book(lab);
    lab.goTo(visit, 10);
    await byPractice(lab, visit, "no_show");
    lab.goTo(visit, 3 * HOUR);
  },
  "link-vencido": async (lab) => lab.goTo(await book(lab), 9 * DAY),
  "link-errado": async (lab) => void (await lab.practice.openLink("nao-existe")),
  "sem-link": async () => {},
  "outro-aparelho": async (lab) => {
    await book(lab);
    await answer(lab, "enough");
    await lab.practice.gateways.patient.lockAnswers();
  },
} satisfies Record<string, (lab: Lab) => Promise<void>>;

export type SituationName = keyof typeof SITUATIONS;

export async function openSituation(name: SituationName): Promise<{ practice: Practice; read: () => number }> {
  const lab = open();
  await lab.practice.ready();
  await SITUATIONS[name](lab);
  return lab;
}
