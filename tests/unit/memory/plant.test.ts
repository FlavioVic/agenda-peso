import { describe, expect, test } from "vitest";
import { isDue } from "@/domain/notices/queue";
import { createPatientUseCases, openPrivateLink } from "@/application/patient-use-cases";
import { createStaffUseCases } from "@/application/staff-use-cases";
import { slotAt, instantOf } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";
import { createClinic, DEMO_ACCESS, plantClinic } from "@/fixtures";
import { createMemoryBackend, type KeyValueStorage } from "@/infrastructure/memory";
import { outerDependencies } from "../application/memory-world";

const MOMENTS: [label: string, now: Instant][] = [
  ["3h", instantOf({ day: "2026-12-17", start: 180 })],
  ["9h55", instantOf({ day: "2026-12-17", start: 595 })],
  ["sexta, 18h", instantOf({ day: "2026-12-18", start: 1080 })],
  ["31 de dezembro", instantOf({ day: "2026-12-31", start: 680 })],
];

const origin = { address: "127.0.0.1", device: "Chrome no Windows", requestId: "pedido-1" };

async function planted(now: Instant, storage: KeyValueStorage | null = null) {
  const clock = { now: () => now };
  const open = () => {
    const backend = createMemoryBackend({ clock, storage });
    return { backend, deps: { ...backend.dependencies, ...outerDependencies } };
  };
  const world = open();
  const clinic = createClinic(now);
  const first = await plantClinic(world.deps, clinic);
  return { ...world, clinic, first, open };
}

async function signedIn({ backend, deps }: Awaited<ReturnType<typeof planted>>) {
  const staff = createStaffUseCases(deps, backend.staffSession(origin), { requireTotp: false });
  const entered = await staff.signIn({ password: DEMO_ACCESS.staff.password, trustDevice: true });
  expect(entered).toEqual({ ok: true, value: "signed_in" });
  return staff;
}

describe.each(MOMENTS)("consultório plantado: %s", (_label, now) => {
  test("o painel entra com o acesso fictício e mostra o dia, pelos casos de uso", async () => {
    const world = await planted(now);
    expect(world.first).toBe(true);
    const staff = await signedIn(world);
    const view = await staff.today();
    expect(view.next).not.toBeNull();
    expect(view.unresolved).toHaveLength(2);
    expect(view.news.map(({ change }) => change).sort()).toEqual(["booked", "intake_corrected", "rescheduled"]);
    expect((await staff.notices()).filter(isDue).length).toBeGreaterThan(0);
    const { appointment } = view.next!;
    expect((await staff.visit(appointment.id))?.appointment.id).toBe(appointment.id);
    expect(slotAt(now).day <= appointment.day).toBe(true);
  });

  test("o link conhecido abre a consulta da paciente de demonstração", async () => {
    const { backend, deps } = await planted(now);
    const session = backend.patientSession(origin);
    expect(await openPrivateLink(deps, session)(DEMO_ACCESS.patient.token)).toBe(true);
    const appointment = await createPatientUseCases(deps, session).appointment();
    expect(appointment).toMatchObject({ patientFirstName: "Helena", status: "confirmed" });
  });
});

test("plantar de novo não duplica, outra página lê o mesmo e recomeçar volta ao vazio", async () => {
  const items = new Map<string, string>();
  const storage: KeyValueStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
  const [, now] = MOMENTS[1]!;
  const world = await planted(now, storage);
  expect(await plantClinic(world.deps, world.clinic)).toBe(false);

  const reopened = world.open();
  expect(await plantClinic(reopened.deps, world.clinic)).toBe(false);
  const staff = await signedIn({ ...world, ...reopened });
  expect((await staff.today()).next).not.toBeNull();

  await reopened.backend.restart();
  expect(await plantClinic(reopened.deps, world.clinic)).toBe(true);
});
