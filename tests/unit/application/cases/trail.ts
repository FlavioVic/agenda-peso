import { beforeEach, describe, expect, it } from "vitest";
import { AccessDenied } from "@/application/access";
import type { StaffGateway } from "@/application/contracts";
import { TooManyRequests } from "@/application/shared/request";
import { createIntakePdf, createStaffUseCases } from "@/application/staff-use-cases";
import { addDays } from "@/domain/scheduling/time";
import { newKey, book, LIA, send, SHRIMP, staffBooking, valueOf, NOBODY } from "../steps";
import { at, MONDAY, type OpenWorld, TODAY, type World } from "../world";

const POLICY = { requireTotp: false };

export function trailCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
  });

  const entries = () => world.read(({ audit }) => audit.recent(50));
  const last = async () => (await entries())[0]!;

  it("abrir a consulta grava quem leu, qual versão e em qual sessão", async () => {
    const { gateway, id } = await book(world);
    await staff.visit(id);
    expect(await last()).toMatchObject({ action: "patient_read", subject: { type: "appointment", id } });
    await send(gateway, SHRIMP);
    await staff.visit(id);
    expect(await last()).toMatchObject({
      actor: "professional",
      action: "intake_read",
      subject: { type: "appointment", id },
      intakeVersion: 1,
      outcome: "ok",
      sessionId: expect.any(String),
      device: "computador do consultório",
      at: world.clock.now(),
    });
  });

  it("no retorno, a linha é da consulta de onde a anamnese veio", async () => {
    const { gateway, id } = await book(world);
    await send(gateway, SHRIMP);
    const slot = { kind: "return" as const, start: at(15) };
    const later = valueOf(await staff.createAppointment(staffBooking({ ...slot, patient: LIA })));
    await staff.visit(later.id);
    expect(await last()).toMatchObject({ action: "intake_read", subject: { id }, intakeVersion: 1 });
  });

  it("se a trilha não grava, o dado não sai", async () => {
    const { gateway, id } = await book(world);
    await send(gateway, SHRIMP);
    const { unitOfWork } = world.deps;
    const broken = {
      ...world.deps,
      unitOfWork: {
        ...unitOfWork,
        run: <T>(work: Parameters<typeof unitOfWork.run<T>>[0]) =>
          unitOfWork.run((repositories) =>
            work({
              ...repositories,
              audit: { ...repositories.audit, append: () => Promise.reject(new Error("disco cheio")) },
            }),
          ),
      },
    };
    const { session } = await world.staff();
    const unlucky = createStaffUseCases(broken, session, POLICY);
    await expect(unlucky.visit(id)).rejects.toThrow("disco cheio");
    await expect(unlucky.today()).rejects.toThrow("disco cheio");
    await expect(createIntakePdf(broken, session, POLICY)(id)).rejects.toThrow("disco cheio");
  });

  describe("PDF", () => {
    it("sai com a versão atual, a hora da consulta para o nome do arquivo, e uma linha na trilha", async () => {
      const { gateway, id } = await book(world);
      const { session } = await world.staff();
      const pdf = createIntakePdf(world.deps, session, POLICY);
      expect(await pdf(id)).toBeNull();
      expect(await last()).toMatchObject({ action: "intake_pdf", outcome: "denied", intakeVersion: null });
      await send(gateway, SHRIMP);
      const file = (await pdf(id))!;
      expect(file).toMatchObject({ day: MONDAY, start: at(10) });
      expect(new TextDecoder().decode(file.bytes)).toContain("Lia Moreira");
      expect(await last()).toMatchObject({ action: "intake_pdf", outcome: "ok", intakeVersion: 1 });
      expect(await staff.intakePdfHref(id)).toContain(id);
    });

    it("60 por hora em cada sessão", async () => {
      const { session } = await world.staff();
      const pdf = createIntakePdf(world.deps, session, POLICY);
      for (let index = 0; index < 60; index++) await pdf(NOBODY);
      await expect(pdf(NOBODY)).rejects.toBeInstanceOf(TooManyRequests);
    });
  });

  describe("leitura negada", () => {
    it("de consulta ou cadastro que não existe também deixa linha", async () => {
      expect(await staff.visit(NOBODY)).toBeNull();
      expect(await last()).toMatchObject({ action: "intake_read", outcome: "denied", subject: { id: NOBODY } });
      expect(await staff.visit("' or 1=1")).toBeNull();
      expect(await last()).toMatchObject({ outcome: "denied", subject: { type: "appointment", id: null } });
      expect(await staff.patient("torto")).toBeNull();
      expect(await last()).toMatchObject({ action: "patient_read", outcome: "denied" });
    });

    it("de quem está fora: não entrega, deixa linha, e não dá para encher a trilha", async () => {
      const { gateway, id } = await book(world);
      await send(gateway, SHRIMP);
      const { session, gateway: outside } = await world.staff("computador da recepção");
      await session.forget("session");
      const before = (await entries()).length;
      await expect(outside.visit(id)).rejects.toBeInstanceOf(AccessDenied);
      expect(await last()).toMatchObject({
        action: "intake_read",
        outcome: "denied",
        sessionId: null,
        subject: { id },
      });
      await expect(outside.patient(NOBODY)).rejects.toBeInstanceOf(AccessDenied);
      await expect(createIntakePdf(world.deps, session, POLICY)(id)).rejects.toBeInstanceOf(AccessDenied);
      for (let index = 0; index < 10; index++) await outside.visit(id).catch(() => null);
      expect((await entries()).length - before).toBe(5);
    });
  });

  it("últimos acessos: 50 linhas, com aparelho e nome, sem nada de saúde", async () => {
    const { id, gateway } = await book(world);
    await send(gateway, SHRIMP);
    const [person] = await staff.patients("lia");
    valueOf(await staff.updatePatient(person!.id, { ...LIA, name: "Lia Moreira Sá" }));
    valueOf(
      await staff.addMeasurements(person!.id, {
        day: TODAY,
        values: [{ measureId: "weight", value: 70 }],
        method: null,
        idempotencyKey: newKey(),
      }),
    );
    const { measures } = (await staff.patient(person!.id))!;
    valueOf(await staff.removeMeasurement(measures[0]!.points[0]!.id));
    await staff.renewPrivateLink(id);
    await staff.visit(id);
    const access = await staff.recentAccess();
    expect(access.map(({ action, appointment, patient }) => [action, appointment?.id ?? null, patient?.name])).toEqual([
      ["intake_read", id, "Lia Moreira Sá"],
      ["link_renewed", id, "Lia Moreira Sá"],
      ["measurement_removed", null, "Lia Moreira Sá"],
      ["patient_read", null, "Lia Moreira Sá"],
      ["patient_updated", null, "Lia Moreira Sá"],
    ]);
    expect(access[0]).toMatchObject({ actor: "professional", device: "computador do consultório" });
    for (let index = 0; index < 50; index++) await staff.visit(id);
    expect(await staff.recentAccess()).toHaveLength(50);
  });

  it("sessão encerrada não faz mais nada no painel", async () => {
    const { session, gateway } = await world.staff("computador da recepção");
    const [reception] = (await staff.security()).sessions.filter(({ current }) => !current);
    await staff.endSession(reception!.id);
    expect((await session.read()).session).not.toBeNull();
    for (const attempt of [
      () => gateway.today(),
      () => gateway.week(MONDAY),
      () => gateway.patients(""),
      () => gateway.createAppointment(staffBooking()),
      () => gateway.saveNote(NOBODY, { text: "", revision: 0 }),
      () => gateway.setStatus(NOBODY, "cancelled"),
    ]) {
      await expect(attempt()).rejects.toBeInstanceOf(AccessDenied);
    }
    expect((await staff.today(addDays(MONDAY, 0))).items).toEqual([]);
  });
}
