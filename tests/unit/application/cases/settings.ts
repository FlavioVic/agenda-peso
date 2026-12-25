import { beforeEach, describe, expect, it } from "vitest";
import type { SettingsInput, StaffGateway } from "@/application/contracts";
import { addDays } from "@/domain/scheduling/time";
import { block, book, CAIO, remindersOf, staffBooking, valueOf } from "../steps";
import { at, MONDAY, type OpenWorld, settings, type World } from "../world";

/** O que muda as horas à venda: bloqueios, expediente e regras. */
export function settingsCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
  });

  const dayOf = async (day: string) => (await staff.week(day)).days.find((item) => item.day === day)!;
  describe("bloqueio", () => {
    it("em cima de consulta marcada avisa antes, não grava, e só entra se ele quiser manter", async () => {
      const { id } = await book(world);
      expect(await staff.previewBlock(block())).toMatchObject([{ id, patient: { name: "Lia Moreira" } }]);
      expect(await staff.createBlock(block())).toEqual({ ok: false, error: "conflicts" });
      expect((await dayOf(MONDAY)).blocks).toEqual([]);
      valueOf(await staff.createBlock(block({ keepAppointments: true })));
      expect(await dayOf(MONDAY)).toMatchObject({
        blocks: [{ reason: "Curso" }],
        items: [{ id, status: "confirmed" }],
      });
    });

    it("o motivo fica em uma linha, sem o que não aparece na tela", async () => {
      valueOf(await staff.createBlock(block({ reason: " Curso\u0000\nde\tfotografia " })));
      expect((await dayOf(MONDAY)).blocks).toMatchObject([{ reason: "Curso de fotografia" }]);
    });

    it("mandado de novo com a mesma chave é o mesmo bloqueio, com o período de agora", async () => {
      const first = block({ reason: "Dentista" });
      const { id } = valueOf(await staff.createBlock(first));
      expect(valueOf(await staff.createBlock({ ...first, end: at(11) }))).toEqual({ id });
      expect((await dayOf(MONDAY)).blocks).toMatchObject([{ id, start: at(8), end: at(11) }]);
      await staff.removeBlock(id);
      expect((await dayOf(MONDAY)).blocks).toEqual([]);
    });

    it("não conta cancelada, vizinha nem a que já terminou", async () => {
      const { gateway } = await book(world);
      valueOf(await gateway.cancel());
      await book(world, { ...CAIO, start: at(14) }, "outro");
      expect(await staff.previewBlock(block())).toEqual([]);
      world.clock.setTo(MONDAY, at(15));
      expect(await staff.previewBlock(block({ start: at(8), end: at(18) }))).toEqual([]);
    });

    it.each([
      ["fim antes do começo", { start: at(12), end: at(8) }],
      ["dias trocados", { toDay: addDays(MONDAY, -1) }],
      ["dia que não existe", { fromDay: "2027-02-30" }],
    ])("%s é `invalid_period`", async (_what, change) => {
      expect(await staff.createBlock(block(change))).toEqual({ ok: false, error: "invalid_period" });
      expect(await staff.previewBlock(block(change))).toEqual([]);
    });

    it("feriado que ele abre não volta sozinho", async () => {
      const holiday = "2027-03-26";
      const [found] = (await dayOf(holiday)).blocks;
      await staff.removeBlock(found!.id);
      expect((await dayOf(holiday)).blocks).toEqual([]);
      expect(await staff.freeSlots({ kind: "first", from: holiday, days: 1 })).toHaveLength(1);
      await staff.removeBlock("torto");
    });

    it("puxa o lembrete para um dia em que ele atende", async () => {
      const { id } = await book(world, { day: addDays(MONDAY, 3) });
      const [before] = await remindersOf(world, id);
      const blocked = before!.dueAt.slice(0, 10);
      valueOf(await staff.createBlock(block({ fromDay: blocked, toDay: blocked, start: 0, end: 1440 })));
      const [after] = await remindersOf(world, id);
      expect(after!.dueAt < before!.dueAt).toBe(true);
      expect(after!.dueAt.slice(0, 10)).not.toBe(blocked);
    });
  });

  describe("ajustes", () => {
    const changed = (change: { rules?: object; practice?: object }): SettingsInput => ({
      rules: { ...settings.rules, ...change.rules },
      practice: { ...settings.practice, ...change.practice },
    });
    const mornings = settings.rules.weekHours.map((periods) => periods.slice(0, 1));

    const save = async (input: SettingsInput) =>
      staff.saveSettings({ ...input, revision: (await staff.settings()).revision });

    it("grava inteiro e normaliza o telefone", async () => {
      const input = changed({ practice: { phone: "(11) 90000-0098", address: "  " }, rules: { horizonDays: 30 } });
      const { revision } = await staff.settings();
      expect(await save(input)).toEqual({ ok: true, value: { revision: revision + 1 } });
      expect(await staff.settings()).toMatchObject({
        rules: { horizonDays: 30 },
        practice: { phone: "11900000098", address: null, professionalName: "Helena Prado" },
      });
    });

    it("os textos ficam em uma linha, e o que só tem caractere invisível está vazio", async () => {
      const practice = { address: "Rua das Laranjeiras,\n100\u0000", city: "São\u0007 Paulo" };
      valueOf(await save(changed({ practice })));
      expect((await staff.settings()).practice).toMatchObject({
        address: "Rua das Laranjeiras, 100",
        city: "São Paulo",
      });
      const blank = await save(changed({ practice: { city: "\u0000" } }));
      expect(blank).toEqual({ ok: false, error: "invalid", fieldId: "city" });
    });

    it.each<[string, { rules?: object; practice?: object }]>([
      ["weekHours.1.0", { rules: { weekHours: [[], [{ start: 600, end: 500 }], [], [], [], [], []] } }],
      ["horizonDays", { rules: { horizonDays: 0 } }],
      ["professionalName", { practice: { professionalName: " " } }],
      ["meetingUrl", { practice: { meetingUrl: "javascript:alert(1)" } }],
      ["phone", { practice: { phone: "123" } }],
    ])("aponta %s e não grava nada", async (fieldId, change) => {
      expect(await save(changed(change))).toEqual({ ok: false, error: "invalid", fieldId });
      expect(await staff.settings()).toMatchObject(settings);
      expect(await staff.previewSettings(changed(change))).toEqual([]);
    });

    it("quem salva por cima do que não viu recebe `conflict`, e o de lá continua valendo", async () => {
      const { revision } = await staff.settings();
      valueOf(await staff.saveSettings({ ...changed({ practice: { city: "Campinas" } }), revision }));
      const late = { ...changed({ rules: { horizonDays: 30 } }), revision };
      expect(await staff.saveSettings(late)).toEqual({ ok: false, error: "conflict" });
      expect(await staff.settings()).toMatchObject({
        rules: { horizonDays: settings.rules.horizonDays },
        practice: { city: "Campinas" },
      });
    });

    it("a mesma gravação de novo não é conflito: a resposta da primeira se perdeu", async () => {
      const { revision } = await staff.settings();
      const input = { ...changed({ rules: { horizonDays: 30 } }), revision };
      const first = await staff.saveSettings(input);
      expect(first).toEqual({ ok: true, value: { revision: revision + 1 } });
      expect(await staff.saveSettings(input)).toEqual(first);
    });

    it("pedido torto é `invalid`, e não derruba o servidor", async () => {
      for (const input of [undefined, null, 42, "texto"]) {
        expect(await staff.saveSettings(input as never)).toMatchObject({ ok: false, error: "invalid" });
        expect(await staff.previewSettings(input as never)).toEqual([]);
      }
    });

    it("mostra antes quem ficaria fora do novo expediente, sem os encaixes que já estavam fora", async () => {
      await book(world);
      const afternoon = await book(world, { ...CAIO, start: at(14) }, "outro");
      valueOf(await staff.createAppointment(staffBooking({ start: at(20) })));
      const reached = await staff.previewSettings(changed({ rules: { weekHours: mornings } }));
      expect(reached.map(({ id }) => id)).toEqual([afternoon.id]);
      expect((await staff.settings()).rules.weekHours).toEqual(settings.rules.weekHours);
    });

    it("passar a fechar nos feriados mostra também quem já estava marcado num deles", async () => {
      const open = changed({ rules: { closesOnHolidays: false } });
      valueOf(await save(open));
      const { id } = await book(world, { day: "2027-03-26" }); // Sexta-feira Santa
      expect((await staff.previewSettings(settings)).map((visit) => visit.id)).toEqual([id]);
      expect(await staff.previewSettings(open)).toEqual([]);
    });

    it("o prazo novo do paciente refaz os lembretes", async () => {
      const { id } = await book(world, { day: addDays(MONDAY, 3) });
      const [before] = await remindersOf(world, id);
      valueOf(await save(changed({ rules: { changeNoticeMinutes: 2880 } })));
      expect((await remindersOf(world, id))[0]!.dueAt < before!.dueAt).toBe(true);
    });
  });
}
