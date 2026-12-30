import { beforeEach, describe, expect, it, vi } from "vitest";
import { REFUSED_PASSWORDS } from "./refused-passwords";
import { denial, duringNextCheck, openStaff, turnTotpOn } from "./staff";
import { createWorld, HOUR, MINUTE, PASSWORD, type World } from "./world";

const NEXT = "cinco jacas na varanda";

let world: World;
const open = (name: string) => openStaff(world, name);
const enter = async (name: string, own = false) => {
  const staff = open(name);
  expect(await staff.enter({ own })).toMatchObject({ ok: true });
  return staff;
};

const trail = () => world.deps.unitOfWork.run(({ audit }) => audit.recent(100));

beforeEach(async () => {
  world = await createWorld();
});

describe("quanto a sessão dura", () => {
  it("aparelho comum cai com 30 min parado; o 'só meu', não", async () => {
    const [shared, own] = [await enter("recepção"), await enter("celular", true)];
    world.clock.advance(30 * MINUTE - 1);
    expect(await shared.isIn()).toBe(true);
    world.clock.advance(30 * MINUTE);
    expect(await shared.isIn()).toBe(false);
    expect(await own.isIn()).toBe(true);
  });

  it("usar empurra os 30 min, mas nenhum dos dois passa de 12 h", async () => {
    const [shared, own] = [await enter("recepção"), await enter("celular", true)];
    for (let turn = 0; turn < 35; turn++) {
      world.clock.advance(20 * MINUTE);
      expect(await shared.isIn()).toBe(true);
    }
    world.clock.advance(20 * MINUTE - 1);
    expect([await shared.isIn(), await own.isIn()]).toEqual([true, true]);
    world.clock.advance(1);
    expect([await shared.isIn(), await own.isIn()]).toEqual([false, false]);
  });

  it("sair vale no pedido seguinte, até para quem guardou o cookie", async () => {
    const phone = await enter("celular", true);
    const { session: kept } = await phone.session.read();
    await phone.signOut();
    expect((await phone.session.read()).session).toBeNull();
    await phone.session.keep("session", kept!, "2099-01-01T00:00:00.000Z");
    expect(await denial(phone.security())).toBe("signed_out");
    await expect(open("nunca entrou").signOut()).resolves.toBeUndefined();
  });
});

describe("sessões abertas", () => {
  it("mostra aparelho e hora, marca a atual e não mostra rede nem hash", async () => {
    await enter("recepção");
    world.clock.advance(MINUTE);
    const phone = await enter("celular", true);
    const { sessions, totpEnabled } = await phone.security();
    expect(totpEnabled).toBe(false);
    expect(sessions.map(({ device, current }) => [device, current])).toEqual([
      ["celular", true],
      ["recepção", false],
    ]);
    expect(Object.keys(sessions[0]!).sort()).toEqual([
      "current",
      "device",
      "expiresAt",
      "id",
      "isAssistant",
      "startedAt",
    ]);
  });

  it("encerra uma, encerra as outras, e a atual fica", async () => {
    const [desk, tablet, phone] = [await enter("recepção"), await enter("tablet"), await enter("celular", true)];
    const { sessions } = await phone.security();
    await phone.endSession(sessions.find(({ device }) => device === "recepção")!.id);
    expect([await desk.isIn(), await tablet.isIn(), await phone.isIn()]).toEqual([false, true, true]);
    await phone.endOtherSessions();
    expect([await tablet.isIn(), await phone.isIn()]).toEqual([false, true]);
  });

  it("encerrar a própria é sair", async () => {
    const phone = await enter("celular", true);
    await phone.endSession((await phone.security()).sessions[0]!.id);
    expect((await phone.session.read()).session).toBeNull();
    expect(await phone.isIn()).toBe(false);
  });

  it("sem sessão, nenhum método responde", async () => {
    const stranger = open("estranho");
    const attempts = [
      stranger.security(),
      stranger.beginTotp(PASSWORD),
      stranger.confirmTotp("000000"),
      stranger.disableTotp("000000"),
      stranger.endSession("x"),
      stranger.endOtherSessions(),
      stranger.changePassword({ current: PASSWORD, next: NEXT }),
    ];
    expect(await Promise.all(attempts.map(denial))).toEqual(Array(attempts.length).fill("signed_out"));
  });
});

describe("trocar a senha", () => {
  it("encerra as outras, vale na hora e fica na trilha", async () => {
    const [desk, tablet, phone] = [await enter("recepção"), await enter("tablet"), await enter("celular", true)];
    const { session: before } = await phone.session.read();
    expect(await phone.changePassword({ current: PASSWORD, next: NEXT })).toEqual({ ok: true, value: null });
    expect([await desk.isIn(), await tablet.isIn(), await phone.isIn()]).toEqual([false, false, true]);
    expect((await phone.security()).sessions).toHaveLength(1);
    expect(await open("recepção").enter()).toMatchObject({ error: "wrong" });
    expect(await open("recepção").enter({ password: NEXT })).toMatchObject({ ok: true });
    expect((await trail()).filter(({ action }) => action === "password_changed")).toMatchObject([{ outcome: "ok" }]);

    // Quem copiou o cookie deste aparelho antes da troca também cai.
    const copy = open("cópia");
    await copy.session.keep("session", before!, "2099-01-01T00:00:00.000Z");
    expect(await copy.isIn()).toBe(false);
  });

  it("não estica as 12 h nem transforma o aparelho da recepção em 'só meu'", async () => {
    const [desk, phone] = [await enter("recepção"), await enter("celular", true)];
    await desk.changePassword({ current: PASSWORD, next: NEXT });
    world.clock.advance(30 * MINUTE);
    expect(await desk.isIn()).toBe(false);

    await phone.enter({ own: true, password: NEXT });
    world.clock.advance(11 * HOUR);
    await phone.changePassword({ current: NEXT, next: PASSWORD });
    const { session: token } = await phone.session.read();
    await phone.session.keep("session", token!, "2099-01-01T00:00:00.000Z");
    world.clock.advance(HOUR - 1);
    expect(await phone.isIn()).toBe(true);
    world.clock.advance(1);
    expect(await phone.isIn()).toBe(false);
  });

  it("de duas trocas ao mesmo tempo, só a primeira vale", async () => {
    const [phone, laptop] = [await enter("celular", true), await enter("notebook", true)];
    duringNextCheck(world, () => laptop.changePassword({ current: PASSWORD, next: NEXT }));
    const late = await phone.changePassword({ current: PASSWORD, next: "seis cajus na rede" });
    expect(late).toMatchObject({ ok: false, error: "wrong" });
    expect(await open("notebook").enter({ password: NEXT })).toMatchObject({ ok: true });
  });

  it("trocar certo não gasta tentativa, nem no aparelho que apagou os cookies", async () => {
    const phone = await enter("celular", true);
    let current = PASSWORD;
    for (let time = 0; time < 6; time++) {
      await phone.session.forget("knownDevice");
      const next = `${NEXT} ${time}`;
      expect(await phone.changePassword({ current, next })).toMatchObject({ ok: true });
      current = next;
    }
  });

  it("recusa senha fraca ou igual à atual sem gastar tentativa", async () => {
    const phone = await enter("celular");
    for (const next of [...REFUSED_PASSWORDS.map(([, refused]) => refused), "x".repeat(5000), PASSWORD]) {
      expect(await phone.changePassword({ current: PASSWORD, next })).toMatchObject({ ok: false, error: "weak" });
    }
    expect(await phone.changePassword({ current: PASSWORD, next: NEXT })).toMatchObject({ ok: true });
  });

  it("senha atual errada conta junto com as da entrada e trava sem derrubar a sessão", async () => {
    const phone = await enter("celular");
    for (let time = 0; time < 5; time++) {
      expect(await phone.changePassword({ current: "nao era esta senha", next: NEXT })).toMatchObject({
        error: "wrong",
      });
    }
    const locked = await phone.changePassword({ current: PASSWORD, next: NEXT });
    expect(locked).toMatchObject({ ok: false, error: "locked", retryAt: expect.any(String) });
    expect(await open("celular").enter()).toMatchObject({ error: "locked" });
    expect(await phone.isIn()).toBe(true);
    expect((await trail()).filter(({ outcome }) => outcome === "denied")).toHaveLength(5);
  });
});

it("nada disso escreve no terminal", async () => {
  const spies = (["log", "info", "warn", "error", "debug"] as const).map((name) => vi.spyOn(console, name));
  const phone = await enter("celular", true);
  await open("estranho").enter({ password: "errada de propósito" });
  const { recoveryCodes } = await turnTotpOn(world, phone);
  await phone.disableTotp(recoveryCodes[0]!);
  await phone.changePassword({ current: PASSWORD, next: NEXT });
  for (const spy of spies) {
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  }
});
