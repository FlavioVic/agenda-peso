// @vitest-environment jsdom
import { act } from "react";
import { beforeEach, expect, test, vi } from "vitest";
import type { PatientGateway } from "@/application/contracts";
import { addDays } from "@/domain/scheduling/time";
import { useBooking } from "@/features/booking/use-booking";
import { openMemoryWorld } from "../application/memory-world";
import { at, MONDAY, TODAY, type World } from "../application/world";
import { gate, losingAnswer, mountHookFor, settle } from "./render";

let world: World;
beforeEach(async () => {
  window.history.replaceState(null, "");
  world = await openMemoryWorld();
});

/** Tudo escolhido e escrito, com o dedo em cima de "Marcar". */
async function readyToBook(book: (real: PatientGateway["book"]) => PatientGateway["book"]) {
  const { gateway } = world.patient();
  const spy = vi.fn(book(gateway.book));
  const patient = { ...gateway, book: spy };
  const { now } = await mountHookFor({ patient }, useBooking, await gateway.bookingOptions());
  await act(async () => now().change({ day: MONDAY, start: at(10) }));
  await act(async () => now().write({ name: "Lia Moreira", phone: "11900000001" }));
  return { now, book: spy };
}

const agenda = async () => {
  const all = await world.read(({ appointments }) => appointments.between(TODAY, addDays(TODAY, 90)));
  return all.map(({ day, start, status, patient }) => [day, start, status, patient.name]);
};
const ONE = [[MONDAY, at(10), "confirmed", "Lia Moreira"]];

test("a resposta de marcar se perde: a tela avisa, guarda o que foi escrito, e o segundo toque não marca outra", async () => {
  const { now } = await readyToBook((real) => losingAnswer(real));
  await act(() => now().book());
  expect(now()).toMatchObject({ booked: null, isBooking: false, person: { name: "Lia Moreira" } });
  expect(now().trouble.status).toBeTruthy();

  await act(() => now().book());
  expect(now().trouble).toMatchObject({ status: null, hours: null });
  expect(now().booked).toMatchObject({ day: MONDAY, start: at(10) });
  expect(await agenda()).toEqual(ONE);
});

test("toque duplo em marcar: um pedido só", async () => {
  const answer = gate();
  const { now, book } = await readyToBook((real) => async (input) => {
    await answer.opened;
    return real(input);
  });
  await act(async () => void now().book());
  expect(now().isBooking).toBe(true);
  await act(async () => void now().book());
  answer.open();
  await settle(20);
  expect(now().booked).not.toBeNull();
  expect(book).toHaveBeenCalledOnce();
  expect(await agenda()).toEqual(ONE);
});
