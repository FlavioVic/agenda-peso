import { beforeEach, describe, expect, it, vi } from "vitest";
import { guardStaff, type GuardedGateway } from "@/application/access";
import { denial, OPEN, openStaff, STRICT } from "./staff";
import { createWorld, HOUR, MINUTE, type World } from "./world";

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

describe("porta dos outros métodos do painel", () => {
  const methods = vi.fn();
  const guard = (staff: ReturnType<typeof open>, policy = OPEN) =>
    guardStaff(world.deps, staff.session, policy, (current) => {
      const record =
        (name: string) =>
        async (...input: unknown[]) =>
          methods(name, current.id, ...input);
      return new Proxy({}, { get: (_target, name) => record(String(name)) }) as GuardedGateway;
    });

  beforeEach(() => methods.mockReset());

  it("nenhum método passa sem sessão, com sessão vencida ou sem o segundo fator exigido", async () => {
    const stranger = guard(open("estranho"));
    const names = Object.keys(stranger) as (keyof GuardedGateway)[];
    expect(names.length).toBeGreaterThan(20);
    const call = (gateway: GuardedGateway) =>
      Promise.all(names.map((name) => denial((gateway[name] as () => Promise<unknown>)())));

    expect(new Set(await call(stranger))).toEqual(new Set(["signed_out"]));
    const phone = await enter("celular", true);
    expect(new Set(await call(guard(phone, STRICT)))).toEqual(new Set(["totp_required"]));
    expect(methods).not.toHaveBeenCalled();
    expect(new Set(await call(guard(phone)))).toEqual(new Set(["passou"]));
    methods.mockReset();
    world.clock.advance(12 * HOUR);
    expect(new Set(await call(guard(phone)))).toEqual(new Set(["signed_out"]));
    expect(methods).not.toHaveBeenCalled();
  });

  it("entrega a sessão conferida e os argumentos", async () => {
    const phone = await enter("celular", true);
    const { sessions } = await phone.security();
    await guard(phone).saveNote("a1", { text: "oi", revision: 2 });
    expect(methods).toHaveBeenCalledWith("saveNote", sessions[0]!.id, "a1", { text: "oi", revision: 2 });
  });

  it("usar qualquer método conta como uso", async () => {
    const desk = await enter("recepção");
    world.clock.advance(20 * MINUTE);
    await guard(desk).today();
    world.clock.advance(20 * MINUTE);
    expect(await desk.isIn()).toBe(true);
  });
});
