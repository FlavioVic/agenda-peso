// @vitest-environment jsdom
import { act } from "react";
import { expect, test, vi } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { ok } from "@/domain/result";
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
