import { expect, test } from "vitest";
import { openStaff } from "./staff";
import { createWorld, PASSWORD } from "./world";

test("espaço ou quebra de linha que veio junto ao colar a senha não atrapalha", async () => {
  const world = await createWorld();
  const enter = (password: string) => openStaff(world, "celular").enter({ password });
  expect(await enter(` ${PASSWORD}\n`)).toEqual({ ok: true, value: "signed_in" });
  expect(await enter(PASSWORD.replace(" ", ""))).toMatchObject({ ok: false, error: "wrong" });
});
