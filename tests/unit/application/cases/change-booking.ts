import { beforeEach, describe, expect, it } from "vitest";
import { InvalidRequest } from "@/application/shared/request";
import { addDays, addMinutes, instantOf } from "@/domain/scheduling/time";
import { book, booking, CAIO, staffBooking, tokenIn, valueOf } from "../steps";
import { at, MONDAY, NOW, type OpenWorld, settings, TODAY, type World } from "../world";

/** O que o paciente faz com a consulta depois de marcada. */
export function changeCases(open: OpenWorld) {
  let world: World;
  beforeEach(async () => {
    world = await open();
  });

  const everyAppointment = () => world.read(({ appointments }) => appointments.between(TODAY, addDays(TODAY, 90)));

  describe("remarcar", () => {
    it("por cima de si mesma: a hora antiga não atrapalha", async () => {
      const { gateway, id } = await book(world);
      const [monday] = (await gateway.rescheduleOptions()).filter(({ day }) => day === MONDAY);
      expect(monday!.starts).toEqual(expect.arrayContaining([at(9, 30), at(10), at(10, 30)]));
      const moved = valueOf(await gateway.reschedule({ day: MONDAY, start: at(10, 30) }));
      expect(moved).toMatchObject({ day: MONDAY, start: at(10, 30), end: at(11, 30) });
      expect(await everyAppointment()).toMatchObject([{ id, start: at(10, 30), sequence: 1 }]);
    });

    it("para a mesma hora não muda nada: é resposta perdida na rede", async () => {
      const { gateway, appointment } = await book(world);
      expect(await gateway.reschedule({ day: MONDAY, start: at(10) })).toEqual({ ok: true, value: appointment });
      expect(await everyAppointment()).toMatchObject([{ sequence: 0 }]);
    });

    it("em cima de outra ou fora do expediente: `slot_taken`. Pedido torto não é hora ocupada", async () => {
      await book(world, { ...CAIO, start: at(14) }, "outro");
      const { gateway } = await book(world);
      for (const slot of [
        { day: MONDAY, start: at(14) },
        { day: MONDAY, start: at(13, 30) },
        { day: MONDAY, start: at(20) },
      ]) {
        expect(await gateway.reschedule(slot)).toEqual({ ok: false, error: "slot_taken" });
      }
      await expect(gateway.reschedule({ day: "amanhã", start: 1 })).rejects.toThrow(InvalidRequest);
    });

    it("até 24 h antes, com esse minuto; um segundo depois, não", async () => {
      const { gateway } = await book(world);
      const deadline = instantOf({ day: addDays(MONDAY, -1), start: at(10) });
      const slot = { day: addDays(MONDAY, 2), start: at(9) };
      world.clock.set(new Date(Date.parse(deadline) + 1000).toISOString());
      expect(await gateway.appointment()).toMatchObject({ canChange: false, changeUntil: deadline });
      expect(await gateway.reschedule(slot)).toEqual({ ok: false, error: "too_late" });
      world.clock.set(deadline);
      expect(await gateway.appointment()).toMatchObject({ canChange: true });
      valueOf(await gateway.reschedule(slot));
    });

    it("sem link: `not_found`, e nenhuma hora oferecida", async () => {
      const { gateway } = world.patient();
      expect(await gateway.reschedule({ day: MONDAY, start: at(10) })).toEqual({ ok: false, error: "not_found" });
      expect(await gateway.rescheduleOptions()).toEqual([]);
    });

    it("a que o consultório cancelou volta pelo mesmo link, sem prazo", async () => {
      const { gateway, id } = await book(world);
      const staff = await world.staff();
      world.clock.setTo(MONDAY, at(8));
      valueOf(await staff.gateway.setStatus(id, "cancelled"));
      expect(await gateway.appointment()).toMatchObject({
        status: "cancelled",
        cancelledByPractice: true,
        canChange: true,
        intake: "closed",
      });
      const moved = valueOf(await gateway.reschedule({ day: addDays(MONDAY, 2), start: at(9) }));
      expect(moved).toMatchObject({ status: "confirmed", cancelledByPractice: false, intake: "not_started" });
    });

    it("a que a própria pessoa cancelou não volta: ela marca outra", async () => {
      const { gateway } = await book(world);
      valueOf(await gateway.cancel());
      expect(await gateway.appointment()).toMatchObject({ canChange: false, cancelledByPractice: false });
      expect(await gateway.rescheduleOptions()).toEqual([]);
      expect(await gateway.reschedule({ day: MONDAY, start: at(14) })).toEqual({ ok: false, error: "too_late" });
    });

    it("guarda a duração combinada, mesmo que os ajustes mudem depois", async () => {
      const { gateway } = await book(world);
      const kinds = { ...settings.rules.kinds, first: { ...settings.rules.kinds.first, durationMinutes: 90 } };
      const changed = { ...settings, rules: { ...settings.rules, kinds } };
      await world.read((repositories) => repositories.settings.save(changed));
      const moved = valueOf(await gateway.reschedule({ day: MONDAY, start: at(14) }));
      expect(moved.end - moved.start).toBe(60);
    });

    it("troca os avisos: conta a hora nova e refaz o lembrete", async () => {
      const { gateway, id } = await book(world);
      valueOf(await gateway.reschedule({ day: addDays(MONDAY, 3), start: at(9) }));
      const open = await world.read(({ notices }) => notices.openForPatients());
      expect(open.filter(({ appointment }) => appointment.id === id).map(({ kind }) => kind)).toEqual([
        "rescheduled",
        "reminder",
      ]);
    });
  });

  describe("cancelar", () => {
    it("solta a hora, fecha as respostas e repetir não é erro", async () => {
      const { gateway } = await book(world);
      expect(await gateway.cancel()).toEqual({ ok: true, value: null });
      expect(await gateway.cancel()).toEqual({ ok: true, value: null });
      expect(await gateway.appointment()).toMatchObject({ status: "cancelled", intake: "closed" });
      await book(world, CAIO, "outro");
    });

    it("depois do prazo, `too_late`; sem link, `not_found`", async () => {
      const { gateway } = await book(world);
      world.clock.setTo(MONDAY, at(9));
      expect(await gateway.cancel()).toEqual({ ok: false, error: "too_late" });
      expect(await world.patient("sem link").gateway.cancel()).toEqual({ ok: false, error: "not_found" });
    });
  });

  it("consulta que já passou não muda mais, e o paciente não lê se veio ou faltou", async () => {
    const { gateway, id } = await book(world);
    const staff = await world.staff();
    world.clock.setTo(MONDAY, at(11));
    valueOf(await staff.gateway.setStatus(id, "no_show"));
    const missed = await gateway.appointment();
    expect(missed).toMatchObject({ status: "completed", canChange: false, intake: "closed" });
    expect(await gateway.cancel()).toEqual({ ok: false, error: "too_late" });
    expect(await gateway.reschedule({ day: addDays(MONDAY, 2), start: at(9) })).toMatchObject({ error: "too_late" });
    valueOf(await staff.gateway.setStatus(id, "confirmed"));
    valueOf(await staff.gateway.setStatus(id, "completed"));
    expect(await gateway.appointment()).toEqual(missed);
  });

  it("encaixe do painel aparece para o paciente pelo link que o painel devolveu", async () => {
    const staff = await world.staff();
    const created = valueOf(await staff.gateway.createAppointment(staffBooking({ day: TODAY, start: at(10) })));
    const phone = world.patient();
    await phone.session.keep("link", tokenIn(created.privateLink), addMinutes(NOW, 1440));
    expect(await phone.gateway.appointment()).toMatchObject({ day: TODAY, start: at(10), canChange: false });
    expect(await phone.gateway.book(booking())).toMatchObject({ ok: true });
  });
}
