import { beforeEach, describe, expect, it } from "vitest";
import type { PatientGateway } from "@/application/contracts";
import { addDays } from "@/domain/scheduling/time";
import { createReservation } from "@/features/booking/reserve";
import { openMemoryWorld } from "../application/memory-world";
import { booking, CAIO, newKey } from "../application/steps";
import { at, MONDAY, TODAY, type World } from "../application/world";

const { idempotencyKey: _, ...order } = booking();

describe("marcar quando a resposta se perde", () => {
  let world: World;
  let reserve: ReturnType<typeof createReservation>;
  /** Quantas respostas de `book` ainda se perdem depois de chegar ao servidor. */
  let lost: number;

  beforeEach(async () => {
    world = await openMemoryWorld();
    lost = 1;
    const { gateway } = world.patient();
    const shaky: PatientGateway = {
      ...gateway,
      async book(input) {
        const answer = await gateway.book(input);
        if (lost-- > 0) throw new TypeError("Failed to fetch");
        return answer;
      },
    };
    reserve = createReservation(shaky, newKey);
  });

  const agenda = async () => {
    const all = await world.read(({ appointments }) => appointments.between(TODAY, addDays(TODAY, 90)));
    return all
      .filter(({ status }) => status === "confirmed")
      .map(({ day, start, kind, patient }) => ({ day, start, kind, name: patient.name }));
  };
  const wanted = { day: MONDAY, start: at(10), kind: "first", name: "Lia Moreira" };

  it("repetir igual não marca duas", async () => {
    await expect(reserve(order)).rejects.toThrow();
    expect(await reserve(order)).toMatchObject({ ok: true, value: { day: MONDAY, start: at(10) } });
    expect(await agenda()).toEqual([wanted]);
  });

  it("trocou a hora antes de tentar de novo: vale a nova", async () => {
    await expect(reserve(order)).rejects.toThrow();
    expect(await reserve({ ...order, start: at(11) })).toMatchObject({ ok: true, value: { start: at(11) } });
    expect(await agenda()).toEqual([{ ...wanted, start: at(11) }]);
  });

  it("trocou o tipo: a primeira some e só a nova fica", async () => {
    await expect(reserve(order)).rejects.toThrow();
    const answer = await reserve({ ...order, kind: "return", start: at(11) });
    expect(answer).toMatchObject({ ok: true, value: { kind: "return", start: at(11) } });
    expect(await agenda()).toEqual([{ ...wanted, kind: "return", start: at(11) }]);
  });

  it("corrigiu o nome ou o número: a que foi no nome errado some", async () => {
    await expect(reserve(order)).rejects.toThrow();
    expect(await reserve({ ...order, ...CAIO })).toMatchObject({ ok: true, value: { patientFirstName: "Caio" } });
    expect(await agenda()).toEqual([{ ...wanted, name: "Caio Bastos" }]);
  });

  it("a hora nova já foi: diz isso, e a seguinte ainda move a mesma consulta", async () => {
    await world.patient("outro").gateway.book(booking({ ...CAIO, start: at(11) }));
    await expect(reserve(order)).rejects.toThrow();
    expect(await reserve({ ...order, start: at(11) })).toEqual({ ok: false, error: "slot_taken" });
    expect(await reserve({ ...order, start: at(14) })).toMatchObject({ ok: true, value: { start: at(14) } });
    expect((await agenda()).filter(({ name }) => name === "Lia Moreira")).toEqual([{ ...wanted, start: at(14) }]);
  });

  it("recusa de verdade não prende: o pedido seguinte é outro", async () => {
    lost = 0;
    expect(await reserve({ ...order, name: "Lia" })).toMatchObject({ ok: false, error: "invalid_name" });
    expect(await reserve(order)).toMatchObject({ ok: true });
    expect(await agenda()).toEqual([wanted]);
  });
});
