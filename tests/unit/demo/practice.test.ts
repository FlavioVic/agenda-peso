import { describe, expect, test } from "vitest";
import { AccessDenied } from "@/application/access";
import { PATIENT_ERRORS, STAFF_ERRORS } from "@/application/contracts";
import { addDays, slotAt } from "@/domain/scheduling/time";
import { DEMO_ACCESS } from "@/fixtures";
import type { KeyValueStorage } from "@/infrastructure/memory";
import { createPractice, type PracticeOptions } from "../../../demo/practice";

const NOW = "2027-03-15T13:00:00.000Z";
const clockAt = (now: string) => ({ now: () => now });

function createStorage(): KeyValueStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

async function open(options: Partial<PracticeOptions> = {}) {
  const address = (path: string) => `https://exemplo.com.br/x/y/#${path}`;
  const practice = createPractice({ storage: null, clock: clockAt(NOW), address, version: "1", ...options });
  await practice.ready();
  return practice;
}

type Practice = Awaited<ReturnType<typeof open>>;

async function book({ gateways: { patient } }: Practice) {
  const [first] = (await patient.bookingOptions()).kinds;
  const [day] = first!.days;
  const slot = { day: day!.day, start: day!.starts[0]! };
  const booked = await patient.book({
    ...slot,
    kind: "first",
    mode: "in_person",
    name: "Joana Prado Lima",
    phone: "11 98888-7777",
    idempotencyKey: crypto.randomUUID(),
  });
  expect(booked.ok).toBe(true);
  return slot;
}

const findJoana = async ({ gateways: { staff } }: Practice, day: string) =>
  (await staff.week(day)).days
    .flatMap(({ items }) => items)
    .find((item) => "patient" in item && item.patient.name === "Joana Prado Lima");

describe("consultório no navegador", () => {
  test("todo método com erro no contrato existe nos dois lados", async () => {
    const { gateways } = await open();
    expect(Object.keys(gateways.patient)).toEqual(expect.arrayContaining(Object.keys(PATIENT_ERRORS)));
    expect(Object.keys(gateways.staff)).toEqual(expect.arrayContaining(Object.keys(STAFF_ERRORS)));
  });

  test("o que o paciente marca aparece no painel, sem entrar de novo", async () => {
    const practice = await open();
    const { day, start } = await book(practice);
    expect(await findJoana(practice, day)).toMatchObject({ start });
  });

  test("o link leva a pasta e o token, e abre a mesma consulta", async () => {
    const practice = await open();
    const { day } = await book(practice);
    const link = await practice.gateways.patient.privateLink();
    expect(link).toMatch(/^https:\/\/exemplo\.com\.br\/x\/y\/#\/c\/[\w-]{43}$/);
    await practice.openLink(DEMO_ACCESS.patient.token);
    expect((await practice.gateways.patient.appointment())?.patientFirstName).toBe("Helena");
    expect(await practice.openLink(link.split("/c/")[1]!)).toBe(true);
    expect((await practice.gateways.patient.appointment())?.day).toBe(day);
  });

  test("o link privado leva o endereço de fora, e os arquivos continuam nesta página", async () => {
    const practice = await open({ shareable: (path) => `https://consultorio.exemplo.com.br${path}` });
    await book(practice);
    expect(await practice.gateways.patient.privateLink()).toMatch(
      /^https:\/\/consultorio\.exemplo\.com\.br\/c\/[\w-]{43}$/,
    );
    expect(await practice.gateways.patient.calendarHref()).toMatch(/^https:\/\/exemplo\.com\.br\/x\/y\/#/);
  });

  test("calendário só com link, PDF só com sessão", async () => {
    const practice = await open();
    expect(await practice.calendarFile()).toBeNull();
    await practice.openLink(DEMO_ACCESS.patient.token);
    expect(await practice.calendarFile()).toContain("BEGIN:VEVENT");

    const { days } = await practice.gateways.staff.week(slotAt(NOW).day);
    const { id } = days.flatMap(({ items }) => items).find((item) => "intake" in item && item.intake === "sent")!;
    const pdf = await practice.intakePdf(id);
    expect(new TextDecoder().decode(pdf!.bytes.slice(0, 5))).toBe("%PDF-");
    await practice.gateways.staff.signOut();
    await expect(practice.intakePdf(id)).rejects.toThrow(AccessDenied);
  });

  test("há quem voltou e respondeu de novo, e a ficha mostra o que mudou", async () => {
    const { staff } = (await open()).gateways;
    const [found] = await staff.patients("dalva");
    const { changes, measures } = (await staff.patient(found!.id))!;
    expect(changes.map(({ label }) => label)).toEqual(expect.arrayContaining(["Objetivo", "Condições"]));
    expect(measures.find(({ id }) => id === "weight")?.points).toHaveLength(3);
  });

  test("reabrir continua de onde parou", async () => {
    const storage = createStorage();
    const { day } = await book(await open({ storage }));
    const reopened = await open({ storage });
    expect(await findJoana(reopened, day)).toBeDefined();
    expect((await reopened.gateways.patient.appointment())?.day).toBe(day);
  });

  test("recomeçar, outra versão e agenda de mais de uma semana voltam ao primeiro dia", async () => {
    const storage = createStorage();
    const practice = await open({ storage });
    const { day } = await book(practice);
    await practice.restart();
    expect(await findJoana(practice, day)).toBeUndefined();

    await book(practice);
    expect(await findJoana(await open({ storage, version: "2" }), day)).toBeUndefined();

    await book(await open({ storage, version: "2" }));
    const later = `${addDays(slotAt(NOW).day, 8)}T13:00:00.000Z`;
    const weekLater = await open({ storage, version: "2", clock: clockAt(later) });
    expect(await findJoana(weekLater, day)).toBeUndefined();
    expect((await weekLater.gateways.staff.today()).next).not.toBeNull();
  });

  test("depósito que recusa tudo não atrapalha", async () => {
    const refuse = () => {
      throw new Error("SecurityError");
    };
    const practice = await open({ storage: { getItem: refuse, setItem: refuse, removeItem: refuse } });
    const { day } = await book(practice);
    expect(await findJoana(practice, day)).toBeDefined();
  });
});
