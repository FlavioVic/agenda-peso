import { beforeEach, describe, expect, it } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { InvalidRequest } from "@/application/shared/request";
import { addDays, instantOf } from "@/domain/scheduling/time";
import {
  accept,
  ANSWERS,
  block,
  book,
  CAIO,
  LIA,
  NOBODY,
  remindersOf,
  send,
  staffBooking,
  tokenIn,
  valueOf,
} from "../steps";
import { at, MONDAY, type OpenWorld, settings, TODAY, type World } from "../world";

export function agendaCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
  });

  describe("semana", () => {
    it("traz sete dias a partir da segunda, com expediente, bloqueio, feriado e consultas", async () => {
      const { id } = await book(world);
      const cancelled = await book(world, { ...CAIO, start: at(14) }, "outro");
      valueOf(await cancelled.gateway.cancel());
      valueOf(await staff.createBlock(block({ start: at(16), end: at(18) })));
      const week = await staff.week(addDays(MONDAY, 3));
      expect(week.monday).toBe(MONDAY);
      expect(week.days.map(({ day }) => day)).toEqual(Array.from({ length: 7 }, (_, index) => addDays(MONDAY, index)));
      expect(week.durations).toEqual({ first: 60, return: 30 });
      expect(week.bufferMinutes).toBe(0);
      expect(week.days[0]).toMatchObject({
        hours: [
          { start: at(8), end: at(12) },
          { start: at(13, 30), end: at(18) },
        ],
        items: [{ id, patient: { name: "Lia Moreira", phone: "11900000001" }, status: "confirmed" }],
        blocks: [{ reason: "Curso", source: "manual" }],
      });
      expect(week.days[6]!.hours).toEqual([]);
      const holiday = (await staff.week("2027-03-26")).days[4]!;
      expect(holiday.blocks).toMatchObject([{ reason: "Sexta-feira Santa", source: "holiday" }]);
    });

    it("as horas livres do painel ignoram antecedência e janela aberta", async () => {
      const [today] = await staff.freeSlots({ kind: "return", from: TODAY, days: 1 });
      expect(today).toMatchObject({ day: TODAY, starts: expect.arrayContaining([at(9, 30)]) });
      const far = addDays(MONDAY, 100);
      expect((await staff.freeSlots({ kind: "first", from: far, days: 5 })).length).toBeGreaterThan(0);
    });
  });

  describe("encaixe", () => {
    it.each([
      ["em hora livre", { start: at(9) }],
      ["fora do expediente", { start: at(19) }],
      ["no domingo", { day: addDays(MONDAY, -1) }],
      ["sobre bloqueio", { start: at(8) }],
      ["colado em outra, dentro da folga", { start: at(11) }],
    ])("%s entra", async (_where, slot) => {
      const rules = { ...settings.rules, bufferMinutes: 15 };
      await world.read((repositories) => repositories.settings.save({ ...settings, rules }));
      await book(world, CAIO);
      valueOf(await staff.createBlock(block({ start: at(8), end: at(9) })));
      const { id, privateLink } = valueOf(await staff.createAppointment(staffBooking(slot)));
      expect(tokenIn(privateLink)).toMatch(/^[\w-]{43}$/);
      expect(await staff.visit(id)).toMatchObject({ appointment: { ...slot, status: "confirmed" } });
    });

    it("em cima de outra consulta, nunca", async () => {
      await book(world, CAIO);
      for (const start of [at(9, 30), at(10), at(10, 30)]) {
        expect(await staff.createAppointment(staffBooking({ start }))).toEqual({ ok: false, error: "slot_taken" });
      }
      expect((await staff.patients("lia")).length).toBe(0);
    });

    it("que não cabe no dia é `past_midnight`, e remarcar para lá também", async () => {
      const late = { day: MONDAY, start: at(23, 30) };
      expect(await staff.createAppointment(staffBooking(late))).toMatchObject({ error: "past_midnight" });
      const { id } = await book(world);
      expect(await staff.reschedule(id, late)).toMatchObject({ error: "past_midnight" });
    });

    it("pelo cadastro não digita nome nem cria outra ficha, e o que não existe é `not_found`", async () => {
      await book(world);
      const [lia] = await staff.patients("");
      const patient = { id: lia!.id };
      const { id } = valueOf(await staff.createAppointment(staffBooking({ patient, kind: "return", start: at(14) })));
      expect((await staff.visit(id))!.appointment).toMatchObject({ patient: lia && { id: lia.id }, end: at(14, 30) });
      expect(await staff.patients("")).toHaveLength(1);
      for (const wrong of [NOBODY, "torto"]) {
        const refused = await staff.createAppointment(staffBooking({ patient: { id: wrong }, start: at(16) }));
        expect(refused).toEqual({ ok: false, error: "not_found" });
      }
    });

    it("por nome e número: o primeiro nome basta, e o mesmo cadastro é reconhecido", async () => {
      const refused = (patient: typeof LIA) => staff.createAppointment(staffBooking({ patient }));
      expect(await refused({ ...LIA, name: "?" })).toEqual({ ok: false, error: "invalid_name", fieldId: "name" });
      expect(await refused({ ...LIA, phone: "1" })).toEqual({ ok: false, error: "invalid_phone", fieldId: "phone" });
      valueOf(await staff.createAppointment(staffBooking({ patient: { ...LIA, name: "Lia" } })));
      valueOf(await staff.createAppointment(staffBooking({ patient: { ...LIA, name: "LÍA" }, start: at(14) })));
      expect(await staff.patients("")).toHaveLength(1);
    });

    it("a mesma tentativa de novo devolve a mesma consulta, com um link que abre", async () => {
      const input = staffBooking();
      const first = valueOf(await staff.createAppointment(input));
      const again = valueOf(await staff.createAppointment(input));
      expect(again.id).toBe(first.id);
      const phone = world.patient();
      for (const { privateLink } of [first, again]) {
        await phone.session.keep("link", tokenIn(privateLink), instantOf({ day: addDays(MONDAY, 9), start: 0 }));
        expect(await phone.gateway.appointment()).not.toBeNull();
      }
      await expect(staff.createAppointment({ ...input, patient: CAIO })).rejects.toBeInstanceOf(InvalidRequest);
    });
  });

  describe("remarcar", () => {
    it("depois da falta é a mesma consulta, com a mesma anamnese e o mesmo link", async () => {
      const { gateway, id, token, session } = await book(world);
      await send(gateway);
      world.clock.setTo(MONDAY, at(12));
      valueOf(await staff.setStatus(id, "no_show"));
      expect(await staff.reschedule(id, { day: addDays(MONDAY, 1), start: at(19) })).toEqual({ ok: true, value: null });
      expect(await staff.visit(id)).toMatchObject({
        appointment: { id, day: addDays(MONDAY, 1), start: at(19), status: "confirmed", intake: "sent" },
        report: { version: 1 },
      });
      expect((await session.read()).link).toBe(token);
      expect(await gateway.appointment()).toMatchObject({ day: addDays(MONDAY, 1), intake: "sent" });
      expect(await remindersOf(world, id)).toEqual([]);
    });

    it("a cancelada volta, e quem ficou com a hora dela impede", async () => {
      const { gateway, id } = await book(world);
      valueOf(await gateway.cancel());
      const other = await book(world, CAIO, "outro");
      expect(await staff.reschedule(id, { day: MONDAY, start: at(10) })).toEqual({ ok: false, error: "slot_taken" });
      valueOf(await other.gateway.cancel());
      valueOf(await staff.reschedule(id, { day: MONDAY, start: at(10) }));
      expect(await gateway.appointment()).toMatchObject({ status: "confirmed" });
    });

    it("não olha o prazo do paciente, só recusa hora que já passou", async () => {
      const { id } = await book(world);
      world.clock.setTo(MONDAY, at(9, 45));
      valueOf(await staff.reschedule(id, { day: MONDAY, start: at(11) }));
      expect(await staff.reschedule(id, { day: MONDAY, start: at(9, 45) })).toEqual({ ok: false, error: "too_late" });
      expect(await staff.reschedule(id, { day: addDays(MONDAY, -3), start: at(9) })).toMatchObject({
        error: "too_late",
      });
    });

    it("a que não existe e a que já foi feita são `not_found`", async () => {
      const slot = { day: addDays(MONDAY, 1), start: at(9) };
      expect(await staff.reschedule(NOBODY, slot)).toEqual({ ok: false, error: "not_found" });
      expect(await staff.reschedule("torto", slot)).toEqual({ ok: false, error: "not_found" });
      const { id } = await book(world);
      world.clock.setTo(MONDAY, at(11));
      valueOf(await staff.setStatus(id, "completed"));
      expect(await staff.reschedule(id, slot)).toEqual({ ok: false, error: "not_found" });
    });
  });

  describe("situação", () => {
    it("falta e atendida só depois do começo, e o engano se desfaz", async () => {
      const { id } = await book(world);
      expect(await staff.setStatus(id, "completed")).toEqual({ ok: false, error: "too_early" });
      expect(await staff.setStatus(id, "no_show")).toEqual({ ok: false, error: "too_early" });
      world.clock.setTo(MONDAY, at(10));
      for (const status of ["no_show", "confirmed", "completed", "completed", "confirmed"] as const) {
        expect(await staff.setStatus(id, status)).toEqual({ ok: true, value: null });
        expect((await staff.visit(id))!.appointment.status).toBe(status);
      }
    });

    it("cancelada não volta por aqui, e depois do fim não se cancela", async () => {
      const { id } = await book(world);
      valueOf(await staff.setStatus(id, "cancelled"));
      expect(await staff.setStatus(id, "confirmed")).toEqual({ ok: false, error: "too_late" });
      const other = await book(world, CAIO, "outro");
      world.clock.setTo(MONDAY, at(11));
      expect(await staff.setStatus(other.id, "cancelled")).toEqual({ ok: false, error: "too_late" });
    });

    it("a que não existe é `not_found`", async () => {
      expect(await staff.setStatus(NOBODY, "cancelled")).toEqual({ ok: false, error: "not_found" });
    });
  });

  it("link novo do painel derruba os outros; preparar mensagem só soma", async () => {
    const { gateway, id } = await book(world);
    valueOf(await staff.prepareMessage(id, "link"));
    expect(await gateway.appointment()).not.toBeNull();
    const link = await staff.renewPrivateLink(id);
    expect(await gateway.appointment()).toBeNull();
    const phone = world.patient("novo");
    await phone.session.keep("link", tokenIn(link), instantOf({ day: addDays(MONDAY, 9), start: 0 }));
    expect(await phone.gateway.appointment()).not.toBeNull();
    await expect(staff.renewPrivateLink(NOBODY)).rejects.toBeInstanceOf(InvalidRequest);
  });

  it("aviso: o que não existe é `not_found`, e o que perdeu o sentido é `stale`", async () => {
    const { id, gateway } = await book(world);
    expect(await staff.prepareMessage(NOBODY, "booked")).toMatchObject({ error: "not_found" });
    expect(await staff.prepareMessage("torto", "booked")).toMatchObject({ error: "not_found" });
    expect(await staff.prepareMessage(id, "cancelled")).toMatchObject({ error: "stale" });
    await accept(gateway);
    valueOf(await gateway.submitIntake({ answers: ANSWERS, revision: 0 }));
    const [first] = await staff.notices();
    await staff.markNotice(first!.id, "sent");
    expect((await staff.notices()).some(({ id: open }) => open === first!.id)).toBe(false);
  });
}
