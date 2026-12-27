// @vitest-environment jsdom
import { act } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import type { PatientGateway } from "@/application/contracts";
import { useIntake } from "@/features/intake/use-intake";
import { openMemoryWorld } from "../application/memory-world";
import { ANSWERS, book, valueOf } from "../application/steps";
import type { World } from "../application/world";
import { gate, losingAnswer, mountHookFor, settle } from "./render";

let world: World;
beforeEach(async () => {
  window.history.replaceState(null, "");
  world = await openMemoryWorld();
});

/** Tudo respondido e aceito, com o dedo em cima de "Mandar". */
async function readyToSend(submit: (real: PatientGateway["submitIntake"]) => PatientGateway["submitIntake"]) {
  const { gateway } = await book(world);
  const { consent, revision } = valueOf(await gateway.intake());
  valueOf(await gateway.acceptConsent(consent.version));
  valueOf(await gateway.saveDraft({ answers: ANSWERS, screenId: "message", revision }));
  const submitIntake = vi.fn(submit(gateway.submitIntake));
  const appointment = (await gateway.appointment())!;
  const start = valueOf(await gateway.intake());
  const onClosed = vi.fn();
  const patient = { ...gateway, submitIntake };
  const { now } = await mountHookFor({ patient }, useIntake, { appointment, start, onClosed });
  return { now, submitIntake, onClosed };
}

/** Quantas versões o nutricionista recebeu. */
const received = async () => {
  const { gateway } = await world.staff();
  const [person] = await gateway.patients("");
  const { next } = (await gateway.patient(person!.id))!;
  const { report, olderReports } = (await gateway.visit(next!.id))!;
  return Number(report !== null) + olderReports.length;
};

test("a resposta de mandar se perde: nada some, e o segundo toque não manda outra versão", async () => {
  const { now, onClosed } = await readyToSend((real) => losingAnswer(real));
  await act(() => now().send());
  expect(now().moment.notice).toBeTruthy();
  expect(now()).toMatchObject({ waiting: null, answers: ANSWERS });
  expect(now().place.view).not.toBe("done");

  await act(() => now().send());
  expect(now().place.view).toBe("done");
  expect(now().hasChanges).toBe(false);
  expect(onClosed).not.toHaveBeenCalled();
  expect(await received()).toBe(1);
});

test("toque duplo em mandar: um pedido só", async () => {
  const answer = gate();
  const { now, submitIntake } = await readyToSend((real) => async (input) => {
    await answer.opened;
    return real(input);
  });
  await act(async () => void now().send());
  expect(now().waiting).toBe("send");
  await act(async () => void now().send());
  answer.open();
  await settle(20);
  expect(now().place.view).toBe("done");
  expect(submitIntake).toHaveBeenCalledOnce();
  expect(await received()).toBe(1);
});
