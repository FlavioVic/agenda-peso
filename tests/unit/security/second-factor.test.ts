import { beforeEach, describe, expect, it } from "vitest";
import { codeFrom, denial, openStaff, type Staff, STRICT, turnTotpOn } from "./staff";
import { createWorld, HOUR, PASSWORD, type World } from "./world";

const NEXT = "cinco jacas na varanda";

let world: World;
const open = (name: string) => openStaff(world, name);
const enter = async (name: string, own = false) => {
  const staff = open(name);
  expect(await staff.enter({ own })).toMatchObject({ ok: true });
  return staff;
};

beforeEach(async () => {
  world = await createWorld();
});

describe("segundo fator", () => {
  it("só liga com o primeiro código certo, e entrega 8 códigos de recuperação uma vez", async () => {
    const [desk, phone] = [await enter("recepção"), await enter("celular", true)];
    const { secret, otpauthUrl } = await phone.beginTotp();
    expect(otpauthUrl).toContain(secret);
    expect(await phone.confirmTotp("000000")).toEqual({ ok: false, error: "wrong" });
    expect((await phone.security()).totpEnabled).toBe(false);
    expect(await open("novo").enter()).toEqual({ ok: true, value: "signed_in" });

    const confirmed = await phone.confirmTotp(codeFrom(secret, world.clock.now()));
    expect(confirmed.ok && new Set(confirmed.value.recoveryCodes).size).toBe(8);
    expect((await phone.security()).totpEnabled).toBe(true);
    expect([await desk.isIn(), await phone.isIn()]).toEqual([false, true]);
  });

  it("confirmar sem ter começado é recusado", async () => {
    expect(await (await enter("celular")).confirmTotp("000000")).toEqual({ ok: false, error: "wrong" });
  });

  it("quem pega a sessão aberta não troca o segredo de um segundo fator já ligado", async () => {
    const phone = await enter("celular", true);
    const { code } = await turnTotpOn(world, phone);
    await expect(phone.beginTotp()).rejects.toThrow();
    expect(await open("notebook").enter({ code: code() })).toMatchObject({ ok: true });
  });

  it("desliga com código ou com código de recuperação, e encerra as outras", async () => {
    for (const how of ["aplicativo", "recuperação"] as const) {
      world = await createWorld();
      const phone = await enter("celular", true);
      const { code, recoveryCodes } = await turnTotpOn(world, phone);
      const desk = open("recepção");
      await desk.enter({ code: code() });
      world.clock.advance(30_000);
      expect(await phone.disableTotp("000000")).toEqual({ ok: false, error: "wrong" });
      expect((await phone.security()).totpEnabled).toBe(true);
      expect(await phone.disableTotp(how === "aplicativo" ? code() : recoveryCodes[3]!)).toMatchObject({ ok: true });
      expect((await phone.security()).totpEnabled).toBe(false);
      expect([await desk.isIn(), await phone.isIn()]).toEqual([false, true]);
      expect(await open("recepção").enter()).toEqual({ ok: true, value: "signed_in" });
    }
  });

  it("depois de desligar, os códigos de recuperação antigos morrem", async () => {
    const phone = await enter("celular", true);
    const first = await turnTotpOn(world, phone);
    await phone.disableTotp(first.code());
    const { unitOfWork, totp, clock } = world.deps;
    const hash = await totp.hashRecoveryCode(first.recoveryCodes[1]!);
    expect(await unitOfWork.run(({ account }) => account.useRecoveryCode(hash, clock.now()))).toBe(false);
    world.clock.advance(HOUR);
    await turnTotpOn(world, phone);
    expect(await open("notebook").enter({ code: first.recoveryCodes[0]! })).toMatchObject({ error: "wrong" });
  });

  it("desligar o que já está desligado não é erro: a resposta anterior pode ter se perdido na rede", async () => {
    const phone = await enter("celular", true);
    for (let time = 0; time < 7; time++) expect(await phone.disableTotp("000000")).toEqual({ ok: true, value: null });
  });

  it("tentar desligar às cegas trava com hora para voltar", async () => {
    const phone = await enter("celular", true);
    const { code } = await turnTotpOn(world, phone);
    for (let time = 0; time < 5; time++) await phone.disableTotp("000000");
    expect(await phone.disableTotp(code())).toMatchObject({ ok: false, error: "wrong", retryAt: expect.any(String) });
    expect((await phone.security()).totpEnabled).toBe(true);
  });

  it.each([
    ["trocar a senha", (staff: Staff) => staff.changePassword({ current: PASSWORD, next: NEXT })],
    ["encerrar as outras", (staff: Staff) => staff.endOtherSessions()],
  ])("%s faz o código voltar nos dois aparelhos 'só meu'", async (_name, act) => {
    const { code } = await turnTotpOn(world, await enter("celular", true));
    const [phone, tablet] = [open("celular"), open("tablet")];
    await phone.enter({ own: true, code: code() });
    world.clock.advance(30_000);
    await tablet.enter({ own: true, code: code() });
    expect(await open("celular").enter({ own: true })).toEqual({ ok: true, value: "signed_in" });

    await act(phone);
    const { passwords, unitOfWork } = world.deps;
    const current = await unitOfWork.run(async ({ account }) => (await account.read()).passwordHash);
    const password = (await passwords.verify(NEXT, current)) ? NEXT : PASSWORD;
    for (const name of ["celular", "tablet"]) {
      expect(await open(name).enter({ own: true, password })).toEqual({ ok: true, value: "needs_code" });
    }
  });

  it.each([
    ["trocar a senha", (staff: Staff) => staff.changePassword({ current: PASSWORD, next: NEXT })],
    ["encerrar as outras", (staff: Staff) => staff.endOtherSessions()],
    ["ligar o segundo fator", (staff: Staff) => turnTotpOn(world, staff)],
    [
      "desligar o segundo fator",
      async (staff: Staff) => staff.disableTotp((await turnTotpOn(world, staff)).recoveryCodes[0]!),
    ],
  ])("%s no meio de um ataque não tranca quem está no aparelho", async (_name, act) => {
    const phone = await enter("celular", true);
    for (let origin = 0; origin < 6; origin++) {
      for (let time = 0; time < 5; time++) {
        await openStaff(world, "robô", { address: `198.51.100.${origin}` }).enter({ password: "errada de propósito" });
      }
    }
    await act(phone);
    await phone.signOut();
    // Senha errada, e não trava: a conta dele continua separada da soma dos estranhos.
    expect(await open("celular").enter({ password: "errada de propósito" })).toMatchObject({ error: "wrong" });
  });
});

describe("REQUIRE_TOTP=1", () => {
  it("sem segundo fator, só deixa ligar e sair (S24)", async () => {
    const phone = openStaff(world, "celular", { policy: STRICT });
    expect(await phone.enter({ own: true })).toEqual({ ok: true, value: "signed_in" });
    const refused = [
      phone.security(),
      phone.endOtherSessions(),
      phone.endSession("x"),
      phone.disableTotp("000000"),
      phone.changePassword({ current: PASSWORD, next: NEXT }),
    ];
    expect(await Promise.all(refused.map(denial))).toEqual(Array(refused.length).fill("totp_required"));
    await turnTotpOn(world, phone);
    expect(await phone.security()).toMatchObject({ totpEnabled: true });
    expect(await denial(phone.endOtherSessions())).toBe("passou");
  });
});
