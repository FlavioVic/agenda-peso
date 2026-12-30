// @vitest-environment jsdom
import { act } from "react";
import { describe, expect, test, vi } from "vitest";
import type { PatientListItem, WeekView } from "@/application/contracts";
import { system } from "@/content/system";
import { FindPerson } from "@/features/staff/agenda/find-person";
import { useFitIn } from "@/features/staff/agenda/use-fit-in";
import { useNewBlock } from "@/features/staff/agenda/use-new-block";
import { useWeek } from "@/features/staff/agenda/use-week";
import { openClinic } from "../staff-agenda/clinic";
import { losingAnswer, mount, mountHook, NOW, settle } from "./render";

const MONDAY = "2027-01-18";
const JOEL: PatientListItem = {
  id: "1",
  name: "Joel Andrade",
  phone: "11912345678",
  next: null,
  lastVisit: null,
  calledOn: null,
};

describe("procurar quem vai ser encaixado", () => {
  const search = async (patients: () => Promise<PatientListItem[]>) => {
    const write = vi.fn();
    const form = { query: "Joel Andrade", known: null, newcomer: null, problems: {}, write };
    const screen = await mount({ patients }, <FindPerson form={form} />);
    await settle(200);
    const enter = () =>
      act(async () =>
        screen.host
          .querySelector("input")!
          .dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })),
      );
    return { ...screen, write, enter };
  };

  test("a busca falhou: a tela diz, e Enter procura de novo em vez de abrir outra ficha", async () => {
    const patients = vi.fn<() => Promise<PatientListItem[]>>().mockRejectedValueOnce(new TypeError("Failed to fetch"));
    patients.mockResolvedValue([JOEL]);
    const { text, write, enter } = await search(patients);
    expect(text()).toContain(system.unexpected);
    await enter();
    expect(write).not.toHaveBeenCalled();
    await settle(200);
    expect(text()).toContain("Joel Andrade");
    expect(text()).not.toContain(system.unexpected);
    await enter();
    expect(write).toHaveBeenCalledWith({ known: JOEL });
  });

  test("a busca respondeu e não achou ninguém: aí sim, Enter começa a ficha", async () => {
    const { write, enter } = await search(async () => []);
    await enter();
    expect(write).toHaveBeenCalledWith({ newcomer: { name: "Joel Andrade", phone: "" } });
  });
});

test("semana: a resposta atrasada não cobre a mais nova", async () => {
  const answers: ((view: WeekView) => void)[] = [];
  const week = () => new Promise<WeekView>((answer) => answers.push(answer));
  const { gateway } = await openClinic(NOW);
  const sample = await gateway.week(MONDAY);
  const view = (monday: string, bufferMinutes: number): WeekView => ({ ...sample, monday, bufferMinutes });
  const hook = await mountHook({ week }, (initial: WeekView) => useWeek(initial, MONDAY), view("2027-01-11", 0));
  // Alguém marcou, e a página trouxe a semana de hoje de novo.
  await hook.give(view("2027-01-11", 1));
  await act(async () => answers[1]!(view(MONDAY, 20)));
  await act(async () => answers[0]!(view(MONDAY, 10)));
  expect(hook.now().view.bufferMinutes).toBe(20);
});

describe("a resposta se perdeu e a pessoa tentou de novo", () => {
  const starts = (view: WeekView, name: string) =>
    view.days.flatMap(({ day, items }) =>
      items.filter(({ patient }) => patient.name === name).map(({ start }) => [day, start]),
    );

  test("encaixe em outra hora leva a mesma consulta; com outro nome, é outra", async () => {
    const { gateway } = await openClinic(NOW);
    const view = await gateway.week(MONDAY);
    const lossy = { ...gateway, createAppointment: losingAnswer(gateway.createAppointment, 2) };
    const slot = (start: number) => ({ day: "2027-01-23", start });
    const use = (at: ReturnType<typeof slot>) => useFitIn(view, at, () => {});
    const hook = await mountHook(lossy, use, slot(600));
    const book = () => act(async () => void (await hook.now().book()));

    await act(async () => hook.now().write({ newcomer: { name: "Rita Lobo", phone: "11912340001" } }));
    await book();
    expect(hook.now().problem).toBe(system.unexpected);
    await hook.give(slot(900));
    await book();
    expect(starts(await gateway.week(MONDAY), "Rita Lobo")).toEqual([["2027-01-23", 900]]);

    await act(async () => hook.now().write({ newcomer: { name: "Rui Lobo", phone: "11912340002" } }));
    await hook.give(slot(1020));
    await book();
    const after = await gateway.week(MONDAY);
    expect(starts(after, "Rita Lobo")).toEqual([["2027-01-23", 900]]);
    expect(starts(after, "Rui Lobo")).toEqual([["2027-01-23", 1020]]);
  });

  test("bloqueio: um só, e o próximo que se abre é outro", async () => {
    const { gateway } = await openClinic(NOW);
    const onMade = vi.fn();
    const now = { day: "2027-01-12", start: 550 };
    const lossy = { ...gateway, createBlock: losingAnswer(gateway.createBlock) };
    const options = { isOpen: true, now, today: undefined, onMade };
    const hook = await mountHook(lossy, (input: typeof options) => useNewBlock(input), options);
    const part = (day: string) => ({ day, month: "01", year: "2027" });
    const save = () => act(async () => void (await hook.now().save()));
    const blocks = async () => (await gateway.week("2027-01-23")).days.flatMap((day) => day.blocks);

    await act(async () => hook.now().write({ quick: "other", from: part("23"), to: part("23"), reason: "Curso" }));
    await settle(300);
    await save();
    await save();
    expect(onMade).toHaveBeenCalledTimes(1);
    expect(await blocks()).toHaveLength(1);

    await act(async () => hook.now().reset());
    await act(async () => hook.now().write({ quick: "other", from: part("24"), to: part("24"), reason: "Viagem" }));
    await settle(300);
    await save();
    expect(await blocks()).toHaveLength(2);
  });
});
