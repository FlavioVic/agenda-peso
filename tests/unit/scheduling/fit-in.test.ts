import { describe, expect, it } from "vitest";
import { scheduleOn } from "@/domain/scheduling/agenda";
import { fitIn } from "@/domain/scheduling/fit-in";
import { agenda, at, block, booked, holiday, MONDAY } from "./sample";

const current = agenda({
  rules: { bufferMinutes: 15 },
  appointments: [
    booked(MONDAY, at(10), at(11), { id: "a" }),
    booked(MONDAY, at(16), at(17), { id: "b", status: "cancelled" }),
  ],
  blocks: [block(MONDAY, { start: at(14), end: at(15) })],
});
const monday = scheduleOn(current, MONDAY);
const fit = (start: number, end: number, ignoreId?: string) => fitIn(monday, { start, end }, 15, ignoreId);

describe("encaixe", () => {
  it("em hora livre não atravessa nada", () => {
    expect(fit(at(8), at(9))).toEqual({ collides: false, crosses: [] });
    expect(fit(at(8, 45), at(9, 45))).toEqual({ collides: false, crosses: [] });
    expect(fit(at(16), at(17))).toEqual({ collides: false, crosses: [] });
  });

  it("avisa quando sai do expediente: de noite, no almoço ou em dia fechado", () => {
    expect(fit(at(18), at(19)).crosses).toEqual(["hours"]);
    expect(fit(at(17, 30), at(18, 30)).crosses).toEqual(["hours"]);
    expect(fit(at(12), at(13)).crosses).toEqual(["hours"]);
    const sunday = scheduleOn(current, "2027-03-14");
    expect(fitIn(sunday, { start: at(10), end: at(11) }, 15)).toEqual({ collides: false, crosses: ["hours"] });
  });

  it("avisa quando come o intervalo de outra consulta, antes ou depois dela", () => {
    expect(fit(at(11), at(11, 30))).toEqual({ collides: false, crosses: ["buffer"] });
    expect(fit(at(9), at(9, 46))).toEqual({ collides: false, crosses: ["buffer"] });
    expect(fit(at(11, 15), at(11, 45)).crosses).toEqual([]);
  });

  it("avisa quando cai sobre um bloqueio", () => {
    expect(fit(at(14, 30), at(15, 30))).toEqual({ collides: false, crosses: ["block"] });
    expect(fit(at(15), at(15, 30)).crosses).toEqual([]);
  });

  it("junta os avisos quando atravessa mais de uma coisa", () => {
    const busy = scheduleOn(
      agenda({ appointments: current.appointments, blocks: [block(MONDAY, { start: at(11), end: at(13) })] }),
      MONDAY,
    );
    expect(fitIn(busy, { start: at(11, 5), end: at(12, 5) }, 15)).toEqual({
      collides: false,
      crosses: ["hours", "buffer", "block"],
    });
  });

  it("nunca cabe em cima de outra consulta, a não ser que seja ela mesma mudando de hora", () => {
    expect(fit(at(10, 30), at(11, 30)).collides).toBe(true);
    expect(fit(at(9), at(12)).collides).toBe(true);
    // Quem está em cima de outra consulta não precisa ouvir também que faltou folga.
    expect(fit(at(10, 30), at(11, 30)).crosses).toEqual([]);
    expect(fit(at(10, 30), at(11, 30), "a")).toEqual({ collides: false, crosses: [] });
  });

  it("não acusa fora do expediente quando dois períodos se encostam", () => {
    const together = {
      ...monday,
      items: [],
      blocks: [],
      hours: [
        { start: at(8), end: at(12) },
        { start: at(12), end: at(18) },
      ],
    };
    expect(fitIn(together, { start: at(11, 30), end: at(12, 30) }, 0).crosses).toEqual([]);
  });
});

describe("o dia montado", () => {
  it("traz expediente, consultas em ordem e bloqueios, sem as canceladas", () => {
    const mixed = agenda({
      appointments: [
        booked(MONDAY, at(15), at(16)),
        booked(MONDAY, at(9), at(10)),
        ...current.appointments,
        booked("2027-03-16", at(9), at(10)),
      ],
      blocks: [...current.blocks, block("2027-03-16"), block("2027-03-10", { toDay: "2027-03-20", id: "viagem" })],
    });
    const day = scheduleOn(mixed, MONDAY);
    expect(day.day).toBe(MONDAY);
    expect(day.hours).toHaveLength(2);
    expect(day.items.map(({ start }) => start)).toEqual([at(9), at(10), at(15)]);
    expect(day.blocks).toHaveLength(2);
  });

  it("guarda o tipo de quem pediu, para o painel não perder o paciente pelo caminho", () => {
    const item = { ...booked(MONDAY, at(9), at(10)), patient: { name: "Lia Prado" } };
    expect(scheduleOn({ ...current, appointments: [item] }, MONDAY).items[0]?.patient.name).toBe("Lia Prado");
  });

  it("não mostra feriado quando o consultório atende em feriado", () => {
    const blocks = [holiday(MONDAY)];
    expect(scheduleOn(agenda({ blocks }), MONDAY).blocks).toHaveLength(1);
    expect(scheduleOn(agenda({ blocks, rules: { closesOnHolidays: false } }), MONDAY).blocks).toEqual([]);
  });
});
