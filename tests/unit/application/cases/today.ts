import { beforeEach, describe, expect, it } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { addDays, instantOf } from "@/domain/scheduling/time";
import { ANSWERS, book, CAIO, send, SHRIMP, staffBooking, valueOf } from "../steps";
import { at, MONDAY, type OpenWorld, TODAY, type World } from "../world";

export function todayCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
  });

  const summaries = async (id: string) =>
    (await world.read(({ audit }) => audit.ofAppointment(id))).filter(({ action }) => action === "summary_read");

  /** Primeira consulta feita na segunda, com alergia, anotação e peso. Depois dela, marca um retorno. */
  async function withReturn() {
    const first = await book(world);
    await send(first.gateway, SHRIMP);
    world.clock.setTo(MONDAY, at(11));
    valueOf(await staff.setStatus(first.id, "completed"));
    valueOf(await staff.saveNote(first.id, { text: "Voltar em 30 dias", revision: 0 }));
    const patientId = (await staff.visit(first.id))!.appointment.patient.id;
    const values = [{ measureId: "weight", value: 71.4 }];
    valueOf(await staff.addMeasurements(patientId, { day: MONDAY, values, method: null }));
    const slot = { day: addDays(MONDAY, 1), start: at(15), kind: "return" as const };
    const { id } = valueOf(await staff.createAppointment(staffBooking({ ...slot, patient: { id: patientId } })));
    return { first, id, patientId };
  }

  describe("a próxima consulta", () => {
    it("sem nada marcado, é nula", async () => {
      expect(await staff.today()).toMatchObject({ day: TODAY, next: null, unresolved: [], news: [], dueNotices: 0 });
    });

    it("traz idade, objetivo e a atenção da anamnese desta consulta", async () => {
      const { gateway, id } = await book(world);
      expect((await staff.today()).next).toMatchObject({
        appointment: { id },
        goal: null,
        alerts: [],
        alertsFrom: null,
      });
      await send(gateway, SHRIMP);
      const { next } = await staff.today();
      expect(next).toMatchObject({ age: 38, goal: "Comer melhor", alertsFrom: null, lastNote: null });
      expect(next!.alerts[0]).toMatchObject({ severity: "critical" });
      expect(next!.alertCount).toBeGreaterThanOrEqual(next!.alerts.length);
      expect(next!.alerts.length).toBeLessThanOrEqual(3);
    });

    it("retorno sem anamnese traz a atenção da última, com o dia dela, e a última anotação", async () => {
      const { id } = await withReturn();
      const { next } = await staff.today();
      expect(next).toMatchObject({ appointment: { id }, alertsFrom: TODAY, lastNote: "Voltar em 30 dias" });
      expect(next!.alerts[0]).toMatchObject({ severity: "critical" });
    });

    it("começou: some tudo o que é de saúde, porque o paciente está vendo a tela", async () => {
      const { gateway, id } = await book(world);
      await send(gateway, SHRIMP);
      world.clock.setTo(MONDAY, at(10));
      const { next } = await staff.today();
      expect(next).toEqual({
        appointment: expect.objectContaining({ id }),
        age: null,
        goal: null,
        alerts: [],
        alertCount: 0,
        alertsFrom: null,
        lastNote: null,
      });
      expect(await summaries(id)).toEqual([]);
    });

    it("a leitura do resumo fica na trilha uma vez por consulta e por sessão", async () => {
      const { gateway, id } = await book(world);
      await staff.today();
      expect(await summaries(id)).toEqual([]);
      await send(gateway, SHRIMP);
      for (let index = 0; index < 3; index++) await staff.today();
      expect(await summaries(id)).toMatchObject([{ actor: "professional", outcome: "ok", intakeVersion: 1 }]);
      const phone = (await world.staff("celular do consultório")).gateway;
      await phone.today();
      await phone.today();
      expect(await summaries(id)).toHaveLength(2);
    });
  });

  it("ter lido só a anotação não esconde da trilha as respostas que chegaram depois", async () => {
    const first = await book(world);
    world.clock.setTo(MONDAY, at(11));
    valueOf(await staff.setStatus(first.id, "completed"));
    valueOf(await staff.saveNote(first.id, { text: "Voltar em 30 dias", revision: 0 }));
    const { gateway, id } = await book(world, { day: addDays(MONDAY, 3) }, "outro");
    await staff.today();
    expect(await summaries(id)).toMatchObject([{ intakeVersion: null }]);
    await send(gateway, SHRIMP);
    for (let index = 0; index < 3; index++) await staff.today();
    expect(await summaries(id)).toMatchObject([{ intakeVersion: 1 }, { intakeVersion: null }]);
    // Leu pelo resumo, e por isso a correção é novidade.
    world.clock.advance(5);
    await send(gateway, { ...SHRIMP, sleep: "poor" });
    expect((await staff.today()).news[0]).toMatchObject({ change: "intake_corrected", appointment: { id } });
  });

  it("trocar o dia muda só a lista", async () => {
    const { id } = await book(world);
    const view = await staff.today(MONDAY);
    expect(view).toMatchObject({ day: MONDAY, items: [{ id }], next: { appointment: { id } } });
    expect((await staff.today()).items).toEqual([]);
    await expect(staff.today("ontem")).rejects.toThrow();
  });

  it("o que ficou sem desfecho aparece até ele dizer, da mais velha para a mais nova", async () => {
    const first = await book(world);
    const second = await book(world, { ...CAIO, start: at(14) }, "outro");
    world.clock.setTo(addDays(MONDAY, 1), at(9));
    expect((await staff.today()).unresolved.map(({ id }) => id)).toEqual([first.id, second.id]);
    valueOf(await staff.setStatus(first.id, "completed"));
    expect((await staff.today()).unresolved.map(({ id }) => id)).toEqual([second.id]);
  });

  it("conta os avisos que a tela de Avisos mostra como atrasados ou de hoje", async () => {
    await book(world);
    const waiting = (await staff.notices()).filter(({ urgency }) => urgency !== "later");
    expect(waiting.length).toBeGreaterThan(0);
    expect((await staff.today()).dueNotices).toBe(waiting.length);
  });

  describe("novidades", () => {
    it("só o que o paciente fez, uma linha por consulta, da mais nova para a mais velha", async () => {
      const lia = await book(world);
      world.clock.advance(10);
      const caio = await book(world, { ...CAIO, start: at(14) }, "outro");
      world.clock.advance(10);
      valueOf(await lia.gateway.reschedule({ day: MONDAY, start: at(8) }));
      valueOf(
        await staff.createAppointment(staffBooking({ patient: { name: "Rui", phone: "11900000003" }, start: at(16) })),
      );
      const { news } = await staff.today();
      expect(news.map(({ change, appointment }) => [change, appointment.id])).toEqual([
        ["rescheduled", lia.id],
        ["booked", caio.id],
      ]);
      expect(news[0]).toMatchObject({ at: world.clock.now(), appointment: { start: at(8) } });
    });

    type Booking = Awaited<ReturnType<typeof book>>;
    const wednesday = { day: addDays(MONDAY, 2), start: at(9) };
    it.each<[string, (booking: Booking) => Promise<unknown>, (id: string) => Promise<unknown>]>([
      ["cancelou, e ele remarcou", ({ gateway }) => gateway.cancel(), (id) => staff.reschedule(id, wednesday)],
      [
        "mudou de hora, e ele mudou de novo",
        ({ gateway }) => gateway.reschedule({ day: MONDAY, start: at(14) }),
        (id) => staff.reschedule(id, wednesday),
      ],
      ["marcou, e ele cancelou", async () => {}, (id) => staff.setStatus(id, "cancelled")],
    ])("a pessoa %s: quem mexeu por último já sabe, e não é novidade", async (_what, first, then) => {
      const booking = await book(world);
      world.clock.advance(5);
      await first(booking);
      expect((await staff.today()).news).toHaveLength(1);
      world.clock.advance(5);
      expect(await then(booking.id)).toMatchObject({ ok: true });
      expect((await staff.today()).news).toEqual([]);
    });

    it("na segunda ainda valem as de sexta de manhã, e na terça, não", async () => {
      const friday = addDays(MONDAY, -3);
      world.clock.setTo(friday, at(8));
      const { id } = await book(world, { day: addDays(MONDAY, 2) });
      world.clock.setTo(MONDAY, at(8));
      expect((await staff.today()).news.map(({ appointment }) => appointment.id)).toEqual([id]);
      world.clock.setTo(addDays(MONDAY, 1), at(8));
      expect((await staff.today()).news).toEqual([]);
    });

    it("no máximo cinco", async () => {
      for (let index = 0; index < 6; index++) {
        const person = { phone: `1190000010${index}`, start: at(8 + index + (index > 3 ? 2 : 0)) };
        await book(world, person, `aparelho ${index}`);
      }
      expect((await staff.today()).news).toHaveLength(5);
    });

    it("correção só é novidade para quem já tinha lido", async () => {
      const { gateway, id } = await book(world);
      await send(gateway);
      world.clock.advance(5);
      await send(gateway, { ...ANSWERS, sleep: "poor" });
      expect((await staff.today()).news.map(({ change }) => change)).toEqual(["booked"]);
      await staff.visit(id);
      world.clock.advance(5);
      await send(gateway, SHRIMP);
      expect((await staff.today()).news.map(({ change }) => change)).toEqual(["intake_corrected", "booked"]);
    });
  });

  describe("consulta aberta", () => {
    it("mostra a versão nova, as antigas e o que mudou, mas nunca o rascunho", async () => {
      const { gateway, id } = await book(world);
      await send(gateway);
      await send(gateway, { ...ANSWERS, sleep: "poor" });
      const { revision } = valueOf(await gateway.intake());
      const answers = { ...ANSWERS, message: "ainda escrevendo" };
      valueOf(await gateway.saveDraft({ answers, screenId: "message", revision }));
      const view = (await staff.visit(id))!;
      expect(view.report).toMatchObject({ version: 2, changes: [{ fieldId: "sleep", before: null }] });
      expect(view.olderReports.map(({ version }) => version)).toEqual([1]);
      expect(view).toMatchObject({ note: { text: "", revision: 0, savedAt: null }, previous: null, lastIntake: null });
      expect(JSON.stringify(view)).not.toContain("ainda escrevendo");
    });

    it("o retorno traz a consulta anterior e a última anamnese", async () => {
      const { first, id } = await withReturn();
      const view = (await staff.visit(id))!;
      expect(view).toMatchObject({ report: null, olderReports: [] });
      expect(view.previous).toEqual({
        appointmentId: first.id,
        day: MONDAY,
        note: "Voltar em 30 dias",
        measures: [{ measureId: "weight", value: 71.4 }],
      });
      expect(view.lastIntake).toMatchObject({ appointmentId: first.id, day: TODAY, report: { version: 1 } });
      expect((await staff.visit(first.id))!).toMatchObject({ previous: null, lastIntake: null });
    });

    it('"primeira" com nome e WhatsApp de uma ficha que já tem consulta avisa, até dizer que a pessoa veio', async () => {
      const first = await book(world);
      expect((await staff.visit(first.id))!.matchesFile).toBe(false);
      world.clock.advance(5);
      const second = await book(world, { day: addDays(MONDAY, 1) }, "outro");
      expect((await staff.visit(second.id))!.matchesFile).toBe(true);
      expect((await staff.visit(first.id))!.matchesFile).toBe(false);
      const third = await book(world, { day: addDays(MONDAY, 2), name: "Rui Prado" }, "terceiro");
      expect((await staff.visit(third.id))!.matchesFile).toBe(false);
      world.clock.setTo(addDays(MONDAY, 1), at(11));
      valueOf(await staff.setStatus(second.id, "completed"));
      expect((await staff.visit(second.id))!.matchesFile).toBe(false);
    });

    it("consulta antiga fica como era: a idade é a daquele dia", async () => {
      const { gateway, id } = await book(world);
      await send(gateway, { ...ANSWERS, birthDate: "1988-04-01" });
      expect((await staff.visit(id))!.report!.age).toBe(38);
      world.clock.setTo("2027-06-01", at(9));
      expect((await staff.visit(id))!.report!.age).toBe(38);
    });

    it("consulta antiga sem anamnese não mostra a que veio depois", async () => {
      const first = await book(world);
      world.clock.setTo(MONDAY, at(11));
      valueOf(await staff.setStatus(first.id, "completed"));
      const second = await book(world, { day: addDays(MONDAY, 3) }, "outro");
      await send(second.gateway, SHRIMP);
      expect((await staff.visit(first.id))!.lastIntake).toBeNull();
    });
  });

  it("a hora da próxima é a do consultório, e não a do servidor", async () => {
    await book(world);
    world.clock.set(instantOf({ day: MONDAY, start: at(23, 30) }));
    expect((await staff.today()).day).toBe(MONDAY);
  });
}
