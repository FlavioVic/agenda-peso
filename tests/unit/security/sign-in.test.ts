import { beforeEach, describe, expect, it } from "vitest";
import { createPasswordHasher } from "@/infrastructure/security/password-hasher";
import { duringNextCheck, openStaff, turnTotpOn } from "./staff";
import { createWorld, DAY, HOUR, MINUTE, PASSWORD, type World } from "./world";

let world: World;
const open = (name: string, address?: string) => openStaff(world, name, address ? { address } : {});
const trail = () => world.deps.unitOfWork.run(({ audit }) => audit.recent(100));
const signedIn = { ok: true, value: "signed_in" };
const wrong = { ok: false, error: "wrong" };
const WRONG_PASSWORD = "quatro mangas na pedra";

async function fail(times: number, name: string, address?: string) {
  for (let time = 0; time < times; time++) {
    expect(await open(name, address).enter({ password: WRONG_PASSWORD })).toMatchObject(wrong);
  }
}

beforeEach(async () => {
  world = await createWorld();
});

describe("entrar com a senha", () => {
  it("abre uma sessão de 12 h guardada só como hash", async () => {
    const phone = open("celular");
    expect(await phone.enter()).toEqual(signedIn);
    const token = (await phone.session.read()).session!;
    const [stored] = await world.deps.unitOfWork.run(({ sessions }) => sessions.active(world.clock.now()));
    expect(token).toMatch(/^[\w-]{43}$/);
    expect(stored).toMatchObject({ hash: await world.deps.tokens.hash(token), device: "celular" });
    expect(Date.parse(stored!.expiresAt) - Date.parse(stored!.startedAt)).toBe(12 * HOUR);
  });

  it("troca o identificador a cada entrada, e o anterior do mesmo aparelho deixa de valer", async () => {
    const phone = open("celular");
    await phone.enter();
    const { session: first } = await phone.session.read();
    await phone.enter();
    const { session: second } = await phone.session.read();
    expect(second).not.toBe(first);
    expect((await phone.security()).sessions).toHaveLength(1);
    await phone.session.keep("session", first!, "2099-01-01T00:00:00.000Z");
    expect(await phone.isIn()).toBe(false);
  });

  it("senha errada não abre nada e fica na trilha, sem a senha", async () => {
    const phone = open("celular");
    expect(await phone.enter({ password: WRONG_PASSWORD })).toEqual(wrong);
    expect(await phone.isIn()).toBe(false);
    expect((await phone.session.read()).knownDevice).toBeNull();
    await phone.enter();
    const entries = await trail();
    expect(entries.map(({ action, outcome, actor }) => [action, outcome, actor])).toEqual([
      ["signed_in", "ok", "professional"],
      ["signed_in", "denied", "professional"],
    ]);
    expect(entries.map(({ sessionId }) => sessionId !== null)).toEqual([true, false]);
    expect(JSON.stringify(entries)).not.toMatch(/mangas|endereço/);
  });

  it("espaço ou quebra de linha que veio junto ao colar não atrapalha", async () => {
    expect(await open("celular").enter({ password: ` ${PASSWORD}\n` })).toEqual(signedIn);
    expect(await open("tablet").enter({ password: PASSWORD.replace(" ", "") })).toEqual(wrong);
  });

  it("conta sem senha não abre com nenhuma", async () => {
    await world.deps.unitOfWork.run(({ account }) => account.update({ passwordHash: "" }));
    expect(await open("celular").enter({ password: "" })).toEqual(wrong);
    expect(await open("celular").enter()).toEqual(wrong);
  });

  it.each([null, {}, { password: 1, trustDevice: true }, { password: "x".repeat(5000), trustDevice: false }])(
    "pedido malformado é recusado como senha errada",
    async (input) => {
      const { signIn } = open("celular");
      expect(await signIn(input as Parameters<typeof signIn>[0])).toEqual(wrong);
    },
  );

  it("refaz o hash com os parâmetros de hoje quando a senha certa aparece", async () => {
    const old = await createPasswordHasher({ cost: 2 ** 9 }).hash(PASSWORD);
    await world.deps.unitOfWork.run(({ account }) => account.update({ passwordHash: old }));
    await fail(1, "celular");
    const stored = () => world.deps.unitOfWork.run(async ({ account }) => (await account.read()).passwordHash);
    expect(await stored()).toBe(old);
    expect(await open("celular").enter()).toEqual(signedIn);
    expect(await stored()).toMatch(/^scrypt\$1024\$/);
    expect(await open("celular").enter()).toEqual(signedIn);
  });

  it("a senha trocada durante a conferência não deixa a antiga entrar", async () => {
    const passwordHash = await world.deps.passwords.hash("outra senha bem comprida");
    duringNextCheck(world, () => world.deps.unitOfWork.run(({ account }) => account.update({ passwordHash })));
    expect(await open("celular").enter()).toEqual(wrong);
  });
});

describe("trava por origem", () => {
  it("cinco erros travam aquela origem, até com a senha certa, até a janela virar", async () => {
    await fail(5, "estranho", "198.51.100.1");
    const retryAt = new Date(Date.parse(world.clock.now()) + 15 * MINUTE).toISOString();
    const locked = { ok: false, error: "locked", retryAt };
    expect(await open("estranho", "198.51.100.1").enter({ password: WRONG_PASSWORD })).toEqual(locked);
    expect(await open("estranho", "198.51.100.1").enter()).toEqual(locked);
    expect(await open("outro", "198.51.100.1").enter()).toEqual(locked);
    expect(await open("outro", "198.51.100.2").enter()).toEqual(signedIn);
    world.clock.advance(15 * MINUTE);
    expect(await open("estranho", "198.51.100.1").enter()).toEqual(signedIn);
  });

  it("não trava o aparelho que já entrou, nem de outra origem nem da mesma", async () => {
    await open("dele", "203.0.113.1").enter();
    await fail(5, "estranho", "203.0.113.1");
    expect(await open("dele", "203.0.113.1").enter()).toEqual(signedIn);
    expect(await open("dele", "192.0.2.7").enter()).toEqual(signedIn);
  });

  it("trinta erros de muitas origens travam desconhecidos, e não o aparelho dele", async () => {
    await open("dele").enter();
    for (let origin = 0; origin < 6; origin++) await fail(5, "robô", `198.51.100.${origin}`);
    expect(await open("novo", "192.0.2.1").enter()).toMatchObject({ error: "locked" });
    expect(await open("dele").enter()).toEqual(signedIn);
    world.clock.advance(HOUR);
    expect(await open("novo", "192.0.2.1").enter()).toEqual(signedIn);
  });

  it("o aparelho conhecido tem a própria conta de cinco", async () => {
    await open("dele").enter();
    await fail(5, "dele");
    expect(await open("dele").enter()).toMatchObject({ error: "locked" });
    expect(await open("outro").enter()).toEqual(signedIn);
  });

  it("copiar o cookie de um aparelho não deixa trancar o dono: a próxima entrada dele já tem outro", async () => {
    await open("dele").enter();
    const stolen = (await open("dele").session.read()).knownDevice!;
    await open("dele").enter();
    await open("ladrão").session.keep("knownDevice", stolen, "2099-01-01T00:00:00.000Z");
    await fail(5, "ladrão");
    expect(await open("dele").enter()).toEqual(signedIn);
  });

  it("cookie copiado antes de encerrar as outras não vale mais nem como aparelho conhecido", async () => {
    const phone = open("dele", "203.0.113.1");
    await phone.enter();
    const copied = (await phone.session.read()).knownDevice!;
    await phone.endOtherSessions();
    await fail(5, "ladrão", "198.51.100.1");
    await open("ladrão").session.keep("knownDevice", copied, "2099-01-01T00:00:00.000Z");
    expect(await open("ladrão", "198.51.100.1").enter()).toMatchObject({ error: "locked" });
  });

  it("insistir enquanto a soma geral está cheia não gasta a conta da própria origem", async () => {
    for (let origin = 0; origin < 6; origin++) await fail(5, "robô", `198.51.100.${origin}`);
    world.clock.advance(50 * MINUTE);
    for (let time = 0; time < 5; time++) expect(await open("novo").enter()).toMatchObject({ error: "locked" });
    world.clock.advance(10 * MINUTE);
    expect(await open("novo").enter()).toEqual(signedIn);
  });

  it("depois de 90 dias o aparelho volta a ser desconhecido, mesmo com o cookie guardado à força", async () => {
    await open("dele", "203.0.113.1").enter();
    const { knownDevice } = await open("dele").session.read();
    world.clock.advance(90 * DAY);
    await open("dele").session.keep("knownDevice", knownDevice!, "2099-01-01T00:00:00.000Z");
    await fail(5, "estranho", "203.0.113.1");
    expect(await open("dele", "203.0.113.1").enter()).toMatchObject({ error: "locked" });
  });

  it("cookie com data adulterada ou lixo é aparelho desconhecido", async () => {
    await fail(5, "estranho", "203.0.113.1");
    for (const value of ["", "x", "a.b.c", "id.2027-03-10.1", `${"a".repeat(36)}.NaN.1`]) {
      const forged = open("adulterado", "203.0.113.1");
      await forged.session.keep("knownDevice", value, "2099-01-01T00:00:00.000Z");
      expect(await forged.enter()).toMatchObject({ error: "locked" });
    }
  });

  it("acerto não conta", async () => {
    for (let time = 0; time < 12; time++) {
      const visitor = open(`novo ${time}`, "198.51.100.9");
      expect(await visitor.enter()).toEqual(signedIn);
    }
  });

  it("vinte senhas erradas ao mesmo tempo: só cinco são conferidas", async () => {
    let checked = 0;
    const { passwords } = world.deps;
    world.deps = {
      ...world.deps,
      passwords: { ...passwords, verify: (...input) => (checked++, passwords.verify(...input)) },
    };
    const results = await Promise.all(
      Array.from({ length: 20 }, () => open("robô", "198.51.100.1").enter({ password: WRONG_PASSWORD })),
    );
    expect(checked).toBe(5);
    expect(results.filter((result) => !result.ok && result.error === "locked")).toHaveLength(15);
  });
});

describe("entrar com o segundo fator ligado", () => {
  const needsCode = { ok: true, value: "needs_code" };

  async function withTotp(own = false) {
    const phone = open("celular");
    await phone.enter({ own });
    return turnTotpOn(world, phone);
  }

  it("pede o código sem abrir sessão, e abre com ele", async () => {
    const { code } = await withTotp();
    const laptop = open("notebook");
    expect(await laptop.enter()).toEqual(needsCode);
    expect(await laptop.session.read()).toEqual({ session: null, knownDevice: null });
    expect(await laptop.enter({ code: code() })).toEqual(signedIn);
    expect(await laptop.isIn()).toBe(true);
  });

  it("o mesmo código não vale duas vezes, nem o que serviu para ligar", async () => {
    const { code } = await withTotp();
    world.clock.advance(-30_000);
    expect(await open("notebook").enter({ code: code() })).toEqual(wrong);
    world.clock.advance(30_000);
    const used = code();
    expect(await open("notebook").enter({ code: used })).toEqual(signedIn);
    expect(await open("tablet").enter({ code: used })).toEqual(wrong);
  });

  it("o mesmo código em dois pedidos ao mesmo tempo abre uma sessão só", async () => {
    const used = (await withTotp()).code();
    const results = await Promise.all(["a", "b", "c", "d"].map((name) => open(name).enter({ code: used })));
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  });

  it("não confere código com a senha errada", async () => {
    const { code } = await withTotp();
    expect(await open("notebook").enter({ password: WRONG_PASSWORD, code: code() })).toEqual(wrong);
    expect(await open("notebook").enter({ code: code() })).toEqual(signedIn);
  });

  it("código errado conta junto com senha errada", async () => {
    const { code } = await withTotp();
    const visitor = () => open("notebook", "198.51.100.1");
    await fail(2, "notebook", "198.51.100.1");
    for (let time = 0; time < 3; time++) expect(await visitor().enter({ code: "000000" })).toEqual(wrong);
    expect(await visitor().enter({ code: code() })).toMatchObject({ error: "locked" });
  });

  it("código de recuperação abre uma vez, digitado como vier", async () => {
    const { recoveryCodes } = await withTotp();
    const typed = recoveryCodes[0]!.toLowerCase().replace(/^(.{5})/, "$1 ");
    expect(await open("notebook").enter({ code: typed })).toEqual(signedIn);
    expect(await open("tablet").enter({ code: typed })).toEqual(wrong);
    expect(await open("tablet").enter({ code: recoveryCodes[1]! })).toEqual(signedIn);
  });

  it("no aparelho 'só meu', o código fica dispensado até o dia 89 e volta no 91", async () => {
    const { code } = await withTotp();
    const phone = () => open("celular");
    expect(await phone().enter({ own: true })).toEqual(needsCode);
    expect(await phone().enter({ own: true, code: code() })).toEqual(signedIn);
    world.clock.advance(45 * DAY);
    expect(await phone().enter({ own: true })).toEqual(signedIn);
    world.clock.advance(44 * DAY);
    expect(await phone().enter({ own: true })).toEqual(signedIn);
    expect(await phone().enter({ own: true, password: WRONG_PASSWORD })).toEqual(wrong);
    world.clock.advance(2 * DAY);
    expect(await phone().enter({ own: true })).toEqual(needsCode);
  });

  it("a dispensa cancelada enquanto a senha é conferida já não vale", async () => {
    const { code } = await withTotp();
    await open("celular").enter({ own: true, code: code() });
    const phone = open("celular");
    duringNextCheck(world, () => phone.endOtherSessions());
    expect(await phone.enter({ own: true })).toEqual(needsCode);
  });

  it("código que ninguém conferiu não estica os 90 dias", async () => {
    const { code } = await withTotp();
    await open("celular").enter({ own: true, code: code() });
    world.clock.advance(60 * DAY);
    expect(await open("celular").enter({ own: true, code: "qualquer" })).toEqual(signedIn);
    world.clock.advance(31 * DAY);
    expect(await open("celular").enter({ own: true })).toEqual(needsCode);
  });

  it("aparelho conhecido que não é só dele pede o código sempre, e desmarcar a caixa volta a pedir", async () => {
    const { code } = await withTotp();
    await open("recepção").enter({ code: code() });
    expect(await open("recepção").enter({ own: true })).toEqual(needsCode);
    world.clock.advance(30_000);
    await open("celular").enter({ own: true, code: code() });
    expect(await open("celular").enter({ own: false })).toEqual(needsCode);
    expect(await open("celular").enter({ own: true })).toEqual(signedIn);
  });

  it("aparelho marcado antes de o segundo fator existir nunca viu código: pede", async () => {
    await open("casa").enter({ own: true });
    await withTotp(true);
    expect(await open("casa").enter({ own: true })).toEqual(needsCode);
    expect(await open("celular").enter({ own: true })).toEqual(needsCode);
  });
});
