// @vitest-environment jsdom
import { act } from "react";
import { expect, test, vi } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { fail, ok } from "@/domain/result";
import { useFirstAccess } from "@/features/sign-in/use-first-access";
import { useRecovery } from "@/features/sign-in/use-recovery";
import { useSignIn } from "@/features/sign-in/use-sign-in";
import { gate, losingAnswer, mountHookFor, settle } from "./render";

const PASSWORD = "uma senha comprida";

/** Senha escrita, com o dedo em cima de "Entrar". */
async function readyToEnter(answer: StaffGateway["signIn"]) {
  const signIn = vi.fn(answer);
  const { now } = await mountHookFor({ staff: { signIn } }, useSignIn, undefined);
  await act(async () => now().setPassword(PASSWORD));
  return { now, signIn };
}

test("a resposta de entrar se perde: a senha continua escrita, e o segundo toque entra", async () => {
  const { now, signIn } = await readyToEnter(losingAnswer(async () => ok("signed_in" as const)));
  await act(() => now().submit());
  expect(now()).toMatchObject({ isIn: false, isSending: false, password: PASSWORD, locked: null });
  expect(now().problem).toBeTruthy();

  await act(() => now().submit());
  expect(now()).toMatchObject({ isIn: true, problem: null });
  expect(signIn.mock.calls[1]).toEqual(signIn.mock.calls[0]);
});

test("a resposta do código se perde: o código continua escrito", async () => {
  const enter = losingAnswer(async () => ok("signed_in" as const));
  const { now } = await readyToEnter(async (input) => (input.code ? enter() : ok("needs_code")));
  await act(() => now().submit());
  expect(now().step).toBe("app-code");
  await act(async () => now().setCode("123456"));
  await act(() => now().submit());
  expect(now()).toMatchObject({ step: "app-code", code: "123456", isIn: false });
  await act(() => now().submit());
  expect(now().isIn).toBe(true);
});

test("toque duplo em entrar: a senha é conferida uma vez, e depois de entrar nenhuma", async () => {
  const answer = gate();
  const { now, signIn } = await readyToEnter(async () => {
    await answer.opened;
    return ok("signed_in");
  });
  await act(async () => void now().submit());
  expect(now().isSending).toBe(true);
  await act(async () => void now().submit());
  answer.open();
  await settle(20);
  expect(now().isIn).toBe(true);
  await act(() => now().submit());
  expect(signIn).toHaveBeenCalledOnce();
});

test("esqueceu a senha: a resposta se perde, o que foi escrito fica, e o aplicativo só é pedido quando precisa", async () => {
  const recover = losingAnswer(async () => ok("needs_code" as const));
  const recoverPassword = vi.fn<StaffGateway["recoverPassword"]>(async (input) =>
    input.appCode ? ok("signed_in") : recover(),
  );
  const { now } = await mountHookFor({ staff: { recoverPassword } }, useRecovery, undefined);
  await act(async () => now().open());
  await act(async () => now().write({ code: "AAAAA-BBBBB", next: PASSWORD }));
  await act(() => now().submit());
  expect(now()).toMatchObject({ isIn: false, asksApp: false, written: { code: "AAAAA-BBBBB", next: PASSWORD } });
  expect(now().problems.code).toBeTruthy();
  await act(() => now().submit());
  expect(now().asksApp).toBe(true);
  await act(async () => now().write({ appCode: "123456" }));
  await act(() => now().submit());
  expect(now().isIn).toBe(true);
  expect(recoverPassword).toHaveBeenLastCalledWith({ code: "AAAAA-BBBBB", next: PASSWORD, appCode: "123456" });
});

const FIRST = {
  setupCode: "0f2c4b6a8d1e3f50",
  password: PASSWORD,
  professionalName: "Marina Lopes",
  professionalCrn: "CRN-3 00000",
  city: "Recife",
  privacyContact: "contato@exemplo.com.br",
};

/** Tudo escrito, no segundo passo. */
async function readyToOpen(answer: StaffGateway["firstAccess"]) {
  const firstAccess = vi.fn(answer);
  const { now } = await mountHookFor({ staff: { firstAccess } }, useFirstAccess, undefined);
  const write = async (names: readonly (keyof typeof FIRST)[]) => {
    for (const name of names) await act(async () => now().write(name)(FIRST[name]));
  };
  await write(["setupCode", "password"]);
  await act(() => now().submit());
  await write(["professionalName", "professionalCrn", "city", "privacyContact"]);
  return { now, firstAccess };
}

test("primeira entrada: campo vazio segura o passo, e só o fim vai ao servidor", async () => {
  const firstAccess = vi.fn(async () => ok(null));
  const { now } = await mountHookFor({ staff: { firstAccess } }, useFirstAccess, undefined);
  await act(() => now().submit());
  expect(now().step).toBe("secret");
  expect(Object.keys(now().problems)).toEqual(["setupCode", "password"]);

  const ready = await readyToOpen(async () => ok(null));
  expect(ready.now().step).toBe("person");
  expect(ready.firstAccess).not.toHaveBeenCalled();
  await act(() => ready.now().submit());
  expect(ready.firstAccess).toHaveBeenCalledWith(FIRST);
  expect(ready.now().isIn).toBe(true);
});

test("primeira entrada recusada volta ao passo em que o problema está, com tudo escrito", async () => {
  const { now } = await readyToOpen(async () => fail("weak"));
  await act(() => now().submit());
  expect(now()).toMatchObject({ step: "secret", written: FIRST, isIn: false });
  expect(now().problems.password).toBeTruthy();
});

test("a resposta da primeira entrada se perde depois de criar a senha: o segundo toque segue para o painel", async () => {
  const { now } = await readyToOpen(losingAnswer(async () => fail("wrong")));
  await act(() => now().submit());
  expect(now()).toMatchObject({ isIn: false, step: "person" });
  await act(() => now().submit());
  expect(now().isIn).toBe(true);
});
