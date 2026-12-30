import { beforeEach, describe, expect, it } from "vitest";
import { dispatchMessages, reopenUndelivered } from "@/application/notices";
import { ok } from "@/domain/result";
import { book, NOBODY, staffBooking, valueOf } from "../steps";
import { outside } from "../outside";
import { at, MONDAY, type OpenWorld, TODAY, type World } from "../world";

const PHONE = "11900000001";

export function automationCases(open: OpenWorld) {
  let world: World;
  let out: ReturnType<typeof outside>;
  beforeEach(async () => {
    world = await open();
    out = outside();
    world.deps.messenger = out.messenger;
    world.deps.assistant = out.assistant;
  });
  const dispatch = () => dispatchMessages(world.deps, out.onError);

  describe("mensagens que saem sozinhas", () => {
    it("quem marca recebe a confirmação na hora, com um link que abre, e só uma vez", async () => {
      const { id } = await book(world);
      expect(await dispatch()).toMatchObject({ sent: 1 });
      expect(out.sent).toEqual([
        expect.objectContaining({ appointmentId: id, kind: "booked", phone: PHONE, patientFirstName: "Lia" }),
      ]);
      expect(out.sent[0]!.link).toMatch(/\/c#.{20,}/);
      expect(await dispatch()).toMatchObject({ sent: 0 });
    });

    it("dois despachantes ao mesmo tempo mandam uma", async () => {
      await book(world);
      await Promise.all([dispatch(), dispatch(), dispatch()]);
      expect(out.sent).toHaveLength(1);
    });

    it("o lembrete sai no dia dele, e não antes", async () => {
      await book(world);
      await dispatch();
      world.clock.setTo("2027-03-11", at(12));
      expect(await dispatch()).toMatchObject({ sent: 0 });
      // A consulta é na segunda, e o último dia de expediente antes dela é a sexta.
      world.clock.setTo("2027-03-12", at(9));
      expect(await dispatch()).toMatchObject({ sent: 1 });
      expect(out.sent.at(-1)).toMatchObject({ kind: "reminder", day: MONDAY, start: at(10) });
    });

    it("de noite ninguém é acordado", async () => {
      world.clock.setTo(TODAY, at(22));
      await book(world);
      expect(await dispatch()).toMatchObject({ sent: 0 });
      world.clock.setTo("2027-03-11", at(8));
      expect(await dispatch()).toMatchObject({ sent: 1 });
    });

    it("mudou antes de sair: vai uma mensagem só, com a hora nova", async () => {
      const { gateway } = await book(world);
      valueOf(await gateway.reschedule({ day: MONDAY, start: at(15) }));
      await dispatch();
      expect(out.sent.map(({ start }) => start)).toEqual([at(15)]);
    });

    it("WhatsApp fora do ar: tenta mais tarde, e a tela conta que parou", async () => {
      await book(world);
      out.isDown = true;
      expect(await dispatch()).toMatchObject({ postponed: 1, sent: 0 });
      expect(out.errors).toHaveLength(1);
      const { gateway } = await world.staff();
      expect((await gateway.notices()).filter(({ isStuck }) => isStuck)).toMatchObject([{ kind: "booked" }]);
      out.isDown = false;
      expect(await dispatch()).toMatchObject({ sent: 0 });
      world.clock.advance(120);
      expect(await dispatch()).toMatchObject({ sent: 1 });
    });

    it("aceitou e não entregou: volta para a fila", async () => {
      await book(world);
      await dispatch();
      await reopenUndelivered(world.deps, out.sent[0]!.noticeId);
      const { gateway } = await world.staff();
      expect((await gateway.notices())[0]).toMatchObject({ kind: "booked", status: "pending", isStuck: true });
      // Aviso que não existe não faz nada.
      await reopenUndelivered(world.deps, NOBODY);
    });

    it("sem WhatsApp configurado nada sai, e a fila continua de quem atende", async () => {
      await book(world);
      expect(await dispatchMessages({ ...world.deps, messenger: null })).toMatchObject({ sent: 0 });
      expect((await (await world.staff()).gateway.notices())[0]).toMatchObject({ status: "pending", isStuck: false });
    });

    it("o painel mostra o que já foi e em que modo está", async () => {
      const { id } = await book(world);
      await dispatch();
      const { gateway } = await world.staff();
      expect(await gateway.sending()).toMatchObject({
        mode: "automatic",
        sent: [{ kind: "booked", sentAt: world.clock.now(), appointment: { id } }],
      });
      world.deps.messenger = { ...out.messenger, isSimulated: true };
      expect(await (await world.staff("vitrine")).gateway.sending()).toMatchObject({ mode: "simulated" });
      world.deps.messenger = null;
      expect(await (await world.staff("sem nada")).gateway.sending()).toEqual({ mode: "manual", sent: [] });
    });

    it("pedir o link põe na fila uma vez; do que não existe ou já passou, recusa", async () => {
      const { id } = await book(world);
      await dispatch();
      const { gateway } = await world.staff();
      valueOf(await gateway.sendNow(id, "link"));
      valueOf(await gateway.sendNow(id, "link"));
      expect(await dispatch()).toMatchObject({ sent: 1 });
      expect(out.sent.at(-1)).toMatchObject({ kind: "link" });
      expect(await gateway.sendNow(NOBODY, "link")).toEqual({ ok: false, error: "not_found" });
      world.clock.setTo(MONDAY, at(12));
      expect(await gateway.sendNow(id, "link")).toEqual({ ok: false, error: "stale" });
    });
  });

  it("consulta marcada pelo painel também avisa sozinha", async () => {
    const { gateway } = await world.staff();
    const made = await gateway.createAppointment(staffBooking());
    expect(made).toMatchObject(ok({}));
    expect(await dispatch()).toMatchObject({ sent: 1 });
  });
}
