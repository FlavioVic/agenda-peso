import type { BookingInput, NewBlockInput, PatientGateway, StaffBooking } from "@/application/contracts";
import type { Answers } from "@/domain/intake/types";
import type { Result } from "@/domain/result";
import { at, MONDAY, type World } from "./world";

let attempts = 0;
export const newKey = () => `00000000-0000-4000-8000-${String(++attempts).padStart(12, "0")}`;

/** Id que não é de ninguém. */
export const NOBODY = "11111111-1111-4111-8111-111111111111";

export const LIA = { name: "Lia Moreira", phone: "(11) 90000-0001" };
export const CAIO = { name: "Caio Bastos", phone: "(11) 90000-0002" };

/** Primeira consulta, presencial, segunda às 10h. */
export const booking = (change: Partial<BookingInput> = {}): BookingInput => ({
  ...LIA,
  kind: "first",
  mode: "in_person",
  day: MONDAY,
  start: at(10),
  idempotencyKey: newKey(),
  ...change,
});

export const staffBooking = (change: Partial<StaffBooking> = {}): StaffBooking => ({
  patient: LIA,
  kind: "first",
  mode: "in_person",
  day: MONDAY,
  start: at(10),
  idempotencyKey: newKey(),
  ...change,
});

/** Segunda de manhã, por cima da consulta das 10h. */
export const block = (change: Partial<NewBlockInput> = {}): NewBlockInput => ({
  fromDay: MONDAY,
  toDay: MONDAY,
  start: at(8),
  end: at(12),
  reason: "Curso",
  keepAppointments: false,
  idempotencyKey: newKey(),
  ...change,
});

export function valueOf<T>(result: Result<T, string>): T {
  if (!result.ok) throw new Error(`Recusado: ${result.error}`);
  return result.value;
}

export const tokenIn = (privateLink: string) => privateLink.split("#")[1]!;

/** Marca pelo aparelho do paciente e devolve o que os testes seguem usando. */
export async function book(world: World, change: Partial<BookingInput> = {}, device?: string) {
  const patient = world.patient(device);
  const input = booking(change);
  const appointment = valueOf(await patient.gateway.book(input));
  const id = await world.read(async ({ appointments }) => (await appointments.findByKey(input.idempotencyKey))!.id);
  return { ...patient, input, appointment, id, token: (await patient.session.read()).link! };
}

export const remindersOf = async (world: World, id: string) =>
  (await world.read(({ notices }) => notices.openForPatients())).filter(
    ({ kind, appointment }) => kind === "reminder" && appointment.id === id,
  );

/** Só as obrigatórias, sem nada que peça atenção. */
export const ANSWERS: Answers = {
  goals: ["eat_better"],
  birthDate: "1988-05-20",
  sexAtBirth: "male",
  takesMedication: "no",
  allergy: "no",
};

export const SHRIMP: Answers = {
  ...ANSWERS,
  allergy: "yes",
  allergyFoods: ["shellfish"],
  allergyReactions: ["breathing"],
};

export async function accept({ intake, acceptConsent }: PatientGateway) {
  const { consent } = valueOf(await intake());
  return valueOf(await acceptConsent(consent.version));
}

/** Aceita e manda, a partir de como está agora. */
export async function send(gateway: PatientGateway, answers: Answers = ANSWERS) {
  await accept(gateway);
  const { revision } = valueOf(await gateway.intake());
  return valueOf(await gateway.submitIntake({ answers, revision }));
}
