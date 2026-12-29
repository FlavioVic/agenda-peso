import { beforeEach, describe, expect, it } from "vitest";
import { valueOf } from "../application/steps";
import { openStaff, SHARED, turnTotpOn } from "./staff";
import { createWorld, PASSWORD, type World } from "./world";

const NEXT = "cinco jacas na varanda";

let world: World;
const open = (name: string) => openStaff(world, name);
const enter = async (name: string) => {
  const staff = open(name);
  expect(await staff.enter()).toMatchObject({ ok: true });
  return staff;
};
const createCodes = async (staff = open("mesa")) => {
  await staff.enter();
  return valueOf(await staff.createRecoveryCodes(PASSWORD)).recoveryCodes;
};

beforeEach(async () => {
  world = await createWorld();
});

describe("códigos para a senha esquecida", () => {
  it("são 8, pedem a senha de hoje, e os novos matam os antigos", async () => {
    const desk = await enter("mesa");
    expect((await desk.security()).recoveryCodesLeft).toBe(0);
    expect(await desk.createRecoveryCodes("chute")).toEqual({ ok: false, error: "wrong" });
    const old = valueOf(await desk.createRecoveryCodes(PASSWORD)).recoveryCodes;
    const fresh = valueOf(await desk.createRecoveryCodes(PASSWORD)).recoveryCodes;
    expect(new Set([...old, ...fresh]).size).toBe(16);
    expect((await desk.security()).recoveryCodesLeft).toBe(8);
    expect(await open("casa").recoverPassword({ code: old[0]!, next: NEXT })).toMatchObject({ error: "wrong" });
  });

  it("sem ter entrado, ninguém faz códigos", async () => {
    await expect(open("rua").createRecoveryCodes(PASSWORD)).rejects.toThrow();
  });

  it("com o segundo fator ligado, só a senha não rende códigos novos", async () => {
    const desk = await enter("mesa");
    await turnTotpOn(world, desk);
    await expect(desk.createRecoveryCodes(PASSWORD)).rejects.toThrow();
  });
});

describe("senha esquecida", () => {
  it("o código troca a senha uma vez, já entra e põe os outros para fora", async () => {
    const desk = await enter("mesa");
    const [code, other] = await createCodes(desk);
    const home = open("casa");
    expect(await home.recoverPassword({ code: ` ${code!.toLowerCase()} `, next: NEXT })).toEqual({
      ok: true,
      value: "signed_in",
    });
    expect([await home.isIn(), await desk.isIn()]).toEqual([true, false]);
    expect((await home.security()).recoveryCodesLeft).toBe(7);
    expect(await open("celular").enter()).toMatchObject({ error: "wrong" });
    expect(await open("celular").enter({ password: NEXT })).toMatchObject({ ok: true });
    expect(await open("rua").recoverPassword({ code: code!, next: PASSWORD })).toMatchObject({ error: "wrong" });
    expect(await open("rua").recoverPassword({ code: other!, next: PASSWORD })).toMatchObject({ ok: true });
  });

  it("senha nova fraca é avisada antes e não gasta o código", async () => {
    const [code] = await createCodes();
    const home = open("casa");
    for (let time = 0; time < 8; time++)
      expect(await home.recoverPassword({ code: code!, next: "curta" })).toMatchObject({ error: "weak" });
    expect(await home.recoverPassword({ code: code!, next: NEXT })).toMatchObject({ ok: true });
  });

  it("chutar códigos trava, soma com as senhas erradas e deixa rastro", async () => {
    await createCodes();
    const street = open("rua");
    for (let time = 0; time < 3; time++)
      expect(await street.recoverPassword({ code: "AAAAA-AAAAA", next: NEXT })).toMatchObject({
        error: "wrong",
        fieldId: "code",
      });
    for (let time = 0; time < 2; time++) await street.enter({ password: "chute" });
    expect(await street.recoverPassword({ code: "AAAAA-AAAAA", next: NEXT })).toMatchObject({ error: "locked" });
    const lines = await world.deps.unitOfWork.run(({ audit }) => audit.recent(50));
    expect(lines.filter((line) => line.action === "password_changed" && line.outcome === "denied")).toHaveLength(3);
  });

  it("com o segundo fator, o papel sozinho não basta, e errar o aplicativo não gasta o papel", async () => {
    const { recoveryCodes, code: appCode } = await turnTotpOn(world, await enter("mesa"));
    const home = open("casa");
    const paper = { code: recoveryCodes[0]!, next: NEXT };
    expect(await home.recoverPassword(paper)).toEqual({ ok: true, value: "needs_code" });
    expect(await home.isIn()).toBe(false);
    expect(await home.recoverPassword({ ...paper, appCode: "000000" })).toMatchObject({ fieldId: "appCode" });
    expect(await open("celular").enter({ password: NEXT })).toMatchObject({ error: "wrong" });
    expect(await home.recoverPassword({ ...paper, appCode: appCode() })).toEqual({ ok: true, value: "signed_in" });
    expect((await home.security()).totpEnabled).toBe(true);
  });

  it("pedido torto é recusado como código errado", async () => {
    expect(await open("rua").recoverPassword(undefined as never)).toMatchObject({ error: "wrong" });
  });
});

describe("vitrine, com a senha de todo mundo", () => {
  it("nenhum visitante troca a senha, liga o código ou tranca os outros", async () => {
    const [code] = await createCodes();
    const visitor = openStaff(world, "visita", { policy: SHARED });
    await visitor.enter();
    expect((await visitor.security()).isShared).toBe(true);
    await expect(visitor.changePassword({ current: PASSWORD, next: NEXT })).rejects.toThrow();
    await expect(visitor.beginTotp(PASSWORD)).rejects.toThrow();
    await expect(visitor.confirmTotp("000000")).rejects.toThrow();
    await expect(visitor.createRecoveryCodes(PASSWORD)).rejects.toThrow();
    expect(await visitor.recoverPassword({ code: code!, next: NEXT })).toMatchObject({ error: "wrong" });
    expect(await open("amigo").enter()).toEqual({ ok: true, value: "signed_in" });
  });
});
