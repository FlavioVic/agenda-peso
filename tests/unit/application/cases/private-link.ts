import { beforeEach, describe, expect, it } from "vitest";
import { calendarFile, openPrivateLink } from "@/application/patient-use-cases";
import { TooManyRequests } from "@/application/shared/request";
import { addDays } from "@/domain/scheduling/time";
import { accept, ANSWERS, book, CAIO, send, tokenIn, valueOf } from "../steps";
import { at, MONDAY, type OpenWorld, type World } from "../world";

const RIGHT = "0001";

export function privateLinkCases(open: OpenWorld) {
  let world: World;
  beforeEach(async () => {
    world = await open();
  });

  const openOn = async (device: string, token: string) => {
    const other = world.patient(device);
    expect(await openPrivateLink(world.deps, other.session)(token)).toBe(true);
    return other;
  };
  const trail = (id: string) => world.read(({ audit }) => audit.ofAppointment(id));

  describe("abrir pelo link", () => {
    it("mostra a consulta, e as respostas pedem os 4 números", async () => {
      const { token, appointment, gateway } = await book(world);
      const other = await openOn("tablet", token);
      expect(await other.gateway.appointment()).toEqual(appointment);
      expect(await other.gateway.intake()).toEqual({ ok: false, error: "needs_unlock" });
      expect(await gateway.intake()).toMatchObject({ ok: true });
    });

    it("de uma consulta não abre outra", async () => {
      const lia = await book(world);
      const caio = await book(world, { ...CAIO, start: at(14) }, "celular do Caio");
      const other = await openOn("tablet", lia.token);
      expect(await other.gateway.appointment()).toMatchObject({ patientFirstName: "Lia", start: at(10) });
      expect(await caio.gateway.appointment()).toMatchObject({ patientFirstName: "Caio", start: at(14) });
    });

    it("errado, vencido e trocado respondem igual, e não derrubam o link que o aparelho já tinha", async () => {
      const { token, gateway } = await book(world);
      const renewed = tokenIn(valueOf(await gateway.replaceLink()));
      const { session, gateway: other } = await openOn("tablet", renewed);
      const tryToken = openPrivateLink(world.deps, session);
      expect(await tryToken("x".repeat(43))).toBe(false);
      expect(await tryToken(token)).toBe(false);
      expect(await other.appointment()).not.toBeNull();
      world.clock.setTo(addDays(MONDAY, 7), at(11));
      expect(await tryToken(renewed)).toBe(false);
      expect(await other.appointment()).toBeNull();
    });

    it("vale até 7 dias depois do fim, e remarcar leva o prazo junto", async () => {
      const { gateway } = await book(world);
      valueOf(await gateway.reschedule({ day: addDays(MONDAY, 1), start: at(10) }));
      world.clock.setTo(addDays(MONDAY, 8), at(10, 59));
      expect(await gateway.appointment()).not.toBeNull();
      world.clock.setTo(addDays(MONDAY, 8), at(11));
      expect(await gateway.appointment()).toBeNull();
    });

    it("30 erros da mesma rede fecham a porta por 15 minutos, até para o link certo", async () => {
      const { token } = await book(world);
      const { session } = world.patient("curioso");
      const tryToken = openPrivateLink(world.deps, session);
      for (let index = 0; index < 30; index++) expect(await tryToken("x".repeat(43))).toBe(false);
      await expect(tryToken(token)).rejects.toBeInstanceOf(TooManyRequests);
      world.clock.advance(15);
      expect(await tryToken(token)).toBe(true);
    });

    it("aparelho já liberado abre o link do lembrete e continua sem pedir os números", async () => {
      const { gateway, session, id } = await book(world);
      const staff = await world.staff();
      const { text } = valueOf(await staff.gateway.prepareMessage(id, "link"));
      const token = /#([\w-]{43})/.exec(text)![1]!;
      expect(await openPrivateLink(world.deps, session)(token)).toBe(true);
      expect(await gateway.intake()).toMatchObject({ ok: true });
    });

    it("cada mensagem soma um link até cinco; depois cai o da mais velha, e nunca o de quem marcou", async () => {
      const { gateway, id } = await book(world);
      const staff = await world.staff();
      const tokens: string[] = [];
      for (let index = 0; index < 5; index++) {
        world.clock.advance(1);
        const { text } = valueOf(await staff.gateway.prepareMessage(id, "link"));
        tokens.push(/#([\w-]{43})/.exec(text)![1]!);
      }
      const opened = await Promise.all(
        tokens.map((token, index) => openPrivateLink(world.deps, world.patient(`aparelho ${index}`).session)(token)),
      );
      expect(opened).toEqual([false, true, true, true, true]);
      expect(await gateway.appointment()).not.toBeNull();
    });

    it("abrir o link de outra consulta tira a liberação", async () => {
      const { gateway, session } = await book(world);
      const caio = await book(world, { ...CAIO, start: at(14) }, "celular do Caio");
      expect(await openPrivateLink(world.deps, session)(caio.token)).toBe(true);
      expect(await gateway.appointment()).toMatchObject({ patientFirstName: "Caio" });
      expect(await gateway.intake()).toEqual({ ok: false, error: "needs_unlock" });
    });
  });

  describe("os 4 números", () => {
    it("certos liberam só este aparelho; errados são `wrong`; os dois ficam na trilha", async () => {
      const { token, id } = await book(world);
      const tablet = await openOn("tablet", token);
      expect(await tablet.gateway.unlockAnswers("9999")).toEqual({ ok: false, error: "wrong" });
      expect(await tablet.gateway.unlockAnswers(RIGHT)).toEqual({ ok: true, value: null });
      expect(await tablet.gateway.intake()).toMatchObject({ ok: true });
      expect(await (await openOn("outro", token)).gateway.intake()).toMatchObject({ error: "needs_unlock" });
      expect((await trail(id)).map(({ actor, action, outcome }) => [actor, action, outcome])).toEqual([
        ["patient", "answers_unlocked", "ok"],
        ["patient", "answers_unlocked", "denied"],
      ]);
    });

    it("sem link, ou com outra coisa no lugar de 4 números: `wrong`", async () => {
      expect(await world.patient().gateway.unlockAnswers(RIGHT)).toEqual({ ok: false, error: "wrong" });
      const { token } = await book(world);
      const tablet = await openOn("tablet", token);
      expect(await tablet.gateway.unlockAnswers("")).toEqual({ ok: false, error: "wrong" });
    });

    it("5 erros travam por 15 minutos, até com os certos, e quem já estava liberado não percebe", async () => {
      const { token, gateway } = await book(world);
      const tablet = await openOn("tablet", token);
      for (let index = 0; index < 5; index++) await tablet.gateway.unlockAnswers("9999");
      expect(await tablet.gateway.unlockAnswers(RIGHT)).toEqual({
        ok: false,
        error: "locked",
        retryAt: expect.any(String),
      });
      expect(await gateway.intake()).toMatchObject({ ok: true });
      world.clock.advance(15);
      expect(await tablet.gateway.unlockAnswers(RIGHT)).toEqual({ ok: true, value: null });
    });

    it("15 no total travam de vez. O painel vê, e só o link novo resolve", async () => {
      const { token, id } = await book(world);
      const tablet = await openOn("tablet", token);
      const staff = await world.staff();
      for (let round = 0; round < 3; round++) {
        expect((await staff.gateway.visit(id))!.answersLocked).toBe(false);
        for (let index = 0; index < 5; index++) await tablet.gateway.unlockAnswers("9999");
        world.clock.advance(15);
      }
      expect(await tablet.gateway.unlockAnswers(RIGHT)).toEqual({ ok: false, error: "locked" });
      expect((await staff.gateway.visit(id))!.answersLocked).toBe(true);

      const renewed = tokenIn(await staff.gateway.renewPrivateLink(id));
      expect((await staff.gateway.visit(id))!.answersLocked).toBe(false);
      expect(await tablet.gateway.appointment()).toBeNull();
      const again = await openOn("tablet", renewed);
      expect(await again.gateway.unlockAnswers(RIGHT)).toEqual({ ok: true, value: null });
    });

    it("travado, insistir não enche a trilha, que não se apaga", async () => {
      const { token, id } = await book(world);
      const tablet = await openOn("tablet", token);
      for (let index = 0; index < 20; index++) await tablet.gateway.unlockAnswers("9999");
      expect(await trail(id)).toHaveLength(5);
    });
  });

  it("esconder as respostas: este aparelho volta a pedir os números, os outros não", async () => {
    const { gateway, session, token } = await book(world);
    const tablet = await openOn("tablet", token);
    valueOf(await tablet.gateway.unlockAnswers(RIGHT));
    const stolen = (await session.read()).unlock!;
    await gateway.lockAnswers();
    expect(await gateway.appointment()).not.toBeNull();
    expect(await gateway.intake()).toEqual({ ok: false, error: "needs_unlock" });
    expect(await tablet.gateway.intake()).toMatchObject({ ok: true });
    // Nem com o segredo antigo de volta no lugar.
    await session.keep("unlock", stolen, addDays(MONDAY, 30));
    expect(await gateway.intake()).toEqual({ ok: false, error: "needs_unlock" });
    await gateway.lockAnswers();
  });

  describe("mandei o link para a pessoa errada", () => {
    it("troca todos os links e mantém este aparelho dentro", async () => {
      const { gateway, session, token, id } = await book(world);
      const stranger = await openOn("curioso", token);
      const link = valueOf(await gateway.replaceLink());
      expect(tokenIn(link)).not.toBe(token);
      expect((await session.read()).link).toBe(tokenIn(link));
      expect(await stranger.gateway.appointment()).toBeNull();
      expect(await gateway.privateLink()).toBe(link);
      expect(await gateway.intake()).toMatchObject({ ok: true });
      expect(await trail(id)).toMatchObject([{ actor: "patient", action: "link_renewed", outcome: "ok" }]);
    });

    it("quem não digitou os 4 números não expulsa o dono", async () => {
      const { token, gateway } = await book(world);
      const stranger = await openOn("curioso", token);
      expect(await stranger.gateway.replaceLink()).toEqual({ ok: false, error: "needs_unlock" });
      expect(await gateway.appointment()).not.toBeNull();
    });

    it("sem link é `not_found`", async () => {
      expect(await world.patient().gateway.replaceLink()).toEqual({ ok: false, error: "not_found" });
      await expect(world.patient().gateway.privateLink()).rejects.toThrow();
    });
  });

  it("nenhum segredo fica guardado: o banco só conhece o hash", async () => {
    const { token, session, id } = await book(world);
    const { unlock } = await session.read();
    const stored = JSON.stringify(await world.read(({ tokens }) => tokens.active(id, world.clock.now())));
    expect(stored).not.toContain(token);
    expect(stored).not.toContain(unlock);
  });

  it("a segunda consulta da mesma pessoa não vê nada da primeira", async () => {
    const first = await book(world);
    await send(first.gateway, { ...ANSWERS, message: "segredo da primeira" });
    const second = await book(world, { kind: "return", start: at(14) }, "outro celular");
    expect(second.appointment.intake).toBe("not_started");
    await accept(second.gateway);
    const state = valueOf(await second.gateway.intake());
    expect(state).toMatchObject({ answers: {}, screenId: null, revision: 0, status: "not_started" });
    expect(JSON.stringify([await second.gateway.appointment(), state])).not.toContain("segredo");
  });

  describe("arquivo de calendário", () => {
    it("tem o mesmo evento sempre, sobe a versão ao remarcar e não leva o link", async () => {
      const { gateway, session, id, token } = await book(world);
      const file = calendarFile(world.deps, session);
      const before = (await file())!;
      expect(before).toContain(`UID:${id}`);
      expect(before).toContain("SEQUENCE:0");
      expect(before).toContain("20270315T100000");
      expect(before).not.toContain(token);
      expect(before).not.toMatch(/nutri|Lia/i);
      valueOf(await gateway.reschedule({ day: MONDAY, start: at(11) }));
      expect(await file()).toContain("SEQUENCE:1");
      valueOf(await gateway.cancel());
      expect(await file()).toContain("STATUS:CANCELLED");
    });

    it("sem link não existe", async () => {
      expect(await calendarFile(world.deps, world.patient().session)()).toBeNull();
    });
  });
}
