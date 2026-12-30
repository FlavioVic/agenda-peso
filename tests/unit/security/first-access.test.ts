import { beforeEach, describe, expect, it } from "vitest";
import { type AccessPolicy, isFirstAccess } from "@/application/access";
import { openStaff } from "./staff";
import { createWorld, type World } from "./world";

const CODE = "0f2c4b6a8d1e3f50";
const POLICY: AccessPolicy = { requireTotp: false, setupCode: CODE };
const INPUT = {
  setupCode: ` ${CODE} `,
  password: "cinco jacas na varanda",
  professionalName: "Marina Lopes",
  professionalCrn: "CRN-3 00000",
  city: "Recife",
  privacyContact: "contato@exemplo.com.br",
};

let world: World;
const open = (name = "mesa", policy = POLICY) => openStaff(world, name, { policy });
const setHash = (passwordHash: string) => world.deps.unitOfWork.run(({ account }) => account.update({ passwordHash }));

beforeEach(async () => {
  world = await createWorld();
  await setHash("");
});

describe("primeira entrada", () => {
  it("cria a senha, grava quem atende e já entra. Depois disso o código não abre mais nada", async () => {
    expect(await isFirstAccess(world.deps, POLICY)).toBe(true);
    const desk = open();
    expect(await desk.firstAccess(INPUT)).toEqual({ ok: true, value: null });
    expect(await desk.isIn()).toBe(true);
    const { practice } = await world.deps.unitOfWork.run(({ settings }) => settings.read());
    expect(practice).toMatchObject({ professionalName: "Marina Lopes", city: "Recife" });

    expect(await isFirstAccess(world.deps, POLICY)).toBe(false);
    const other = open("rua");
    expect(await other.firstAccess({ ...INPUT, password: "outra senha comprida" })).toEqual({
      ok: false,
      error: "wrong",
    });
    expect(await other.enter({ password: INPUT.password })).toMatchObject({ ok: true });
  });

  it("código errado não cria nada, e as tentativas acabam", async () => {
    const street = open("rua");
    for (let turn = 0; turn < 5; turn++)
      expect(await street.firstAccess({ ...INPUT, setupCode: "chute" })).toEqual({ ok: false, error: "wrong" });
    expect(await street.firstAccess(INPUT)).toMatchObject({ ok: false, error: "locked" });
    expect(await street.isIn()).toBe(false);
    expect(await isFirstAccess(world.deps, POLICY)).toBe(true);
  });

  it("senha fraca e campo vazio dizem o que falta, sem gastar tentativa", async () => {
    const desk = open();
    for (let turn = 0; turn < 6; turn++) {
      expect(await desk.firstAccess({ ...INPUT, password: "curta" })).toEqual({ ok: false, error: "weak" });
      expect(await desk.firstAccess({ ...INPUT, city: " " })).toEqual({
        ok: false,
        error: "invalid",
        fieldId: "city",
      });
    }
    expect(await desk.firstAccess(INPUT)).toMatchObject({ ok: true });
  });

  it("dois ao mesmo tempo: um cria, o outro não", async () => {
    const results = await Promise.all(["mesa", "rua"].map((name) => open(name).firstAccess(INPUT)));
    expect(results.filter(({ ok }) => ok)).toHaveLength(1);
  });

  it("sem código na instalação, a porta não existe", async () => {
    expect(await isFirstAccess(world.deps, { requireTotp: false })).toBe(false);
    for (const setupCode of ["", CODE]) {
      const result = await open("rua", { requireTotp: false }).firstAccess({ ...INPUT, setupCode });
      expect(result).toEqual({ ok: false, error: "wrong" });
    }
  });
});
