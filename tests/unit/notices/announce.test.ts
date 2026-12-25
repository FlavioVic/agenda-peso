import { describe, expect, it } from "vitest";
import { announce, replanReminders } from "@/application/notices";
import { openOffice } from "./office";
import { keyed, at, block, LAST_FRIDAY, moment, MONDAY, rules, TUESDAY, WEDNESDAY } from "./sample";

const THURSDAY = "2027-03-11";
const NOW = moment("2027-03-04", 10);
const slot = { day: MONDAY, start: at(10) };

describe("a fila acompanha a consulta", () => {
  it("remarcar troca a confirmação e o lembrete antigos pelos novos", async () => {
    const office = await openOffice(NOW);
    const visit = await office.book(slot);
    expect(await office.open()).toEqual({ booked: NOW, reminder: moment(LAST_FRIDAY, 8) });
    await office.move(visit, { day: "2027-03-10", start: at(9) });
    expect(await office.open()).toEqual({ rescheduled: NOW, reminder: moment("2027-03-08", 8) });
  });

  it("remarcar para cedo demais derruba o lembrete antigo e não cria outro", async () => {
    const office = await openOffice(NOW);
    await office.move(await office.book(slot), { day: "2027-03-05", start: at(17) });
    expect(await office.open()).toEqual({ rescheduled: NOW });
  });

  it("cancelar deixa só o aviso do cancelamento", async () => {
    const office = await openOffice(NOW);
    await office.setStatus(await office.book(slot), "cancelled", "patient");
    expect(await office.open()).toEqual({ cancelled: NOW });
  });

  it("falta marcada por engano: desfazer tira o aviso, e faltar de verdade depois cria outro", async () => {
    const office = await openOffice(NOW);
    const visit = await office.book(slot);
    const after = moment(MONDAY, 11);
    office.at(after);
    await office.setStatus(visit, "no_show");
    expect(await office.open()).toEqual({ missed: after });
    await office.setStatus(visit, "confirmed");
    expect(await office.open()).toEqual({});
    await office.setStatus(visit, "no_show");
    expect(await office.open()).toEqual({ missed: after });
    await office.move(visit, { day: "2027-03-22", start: at(9) }, "professional");
    expect(await office.open()).toEqual({ rescheduled: after, reminder: moment("2027-03-19", 8) });
  });

  it("atendida não deixa nada para trás", async () => {
    const office = await openOffice(NOW);
    const visit = await office.book(slot);
    office.at(moment(MONDAY, 11));
    await office.setStatus(visit, "completed");
    expect(await office.open()).toEqual({});
  });

  it("se a transação se desfaz, os avisos não nascem", async () => {
    const office = await openOffice(NOW);
    const visit = await office.book(slot);
    await expect(
      office.read(async (repositories) => {
        await announce(repositories, office.deps, { type: "cancelled", by: "patient", appointment: visit });
        throw new Error("a rede caiu");
      }),
    ).rejects.toThrow("a rede caiu");
    expect(await office.open()).toHaveProperty("reminder");
  });
});

describe("e-mail pendente", () => {
  const tomorrow = { day: TUESDAY, start: at(16) };

  it("duas mudanças seguidas viram um e-mail só, com o estado final", async () => {
    const office = await openOffice(moment(MONDAY, 9));
    const visit = await office.book(tomorrow);
    await office.setStatus(visit, "cancelled", "patient");
    expect(await office.mailDue()).toMatchObject([{ appointment: { status: "cancelled" } }]);
  });

  it("outra mudança para longe não apaga o aviso de que amanhã ficou livre", async () => {
    const office = await openOffice(moment(MONDAY, 9));
    const moved = await office.move(await office.book(tomorrow), { day: "2027-03-22", start: at(9) });
    await office.move(moved, { day: "2027-03-23", start: at(9) });
    expect(await office.mailDue()).toMatchObject([{ appointment: { day: "2027-03-23" } }]);
  });
});

describe("mudou a regra ou o bloqueio", () => {
  const replan = (office: Awaited<ReturnType<typeof openOffice>>) =>
    office.read((repositories) => replanReminders(repositories, office.deps));

  it("bloquear a sexta leva o lembrete para a quinta, e desbloquear traz de volta", async () => {
    const office = await openOffice(NOW);
    await office.book(slot);
    const course = block(LAST_FRIDAY);
    await office.read(({ blocks }) => blocks.add(keyed(course)));
    await replan(office);
    expect((await office.open()).reminder).toBe(moment(THURSDAY, 8));
    await office.read(({ blocks }) => blocks.remove(course.id));
    await replan(office);
    expect((await office.open()).reminder).toBe(moment(LAST_FRIDAY, 8));
  });

  it("prazo do paciente de 24 h para 48 h: o lembrete anda junto", async () => {
    const office = await openOffice(NOW);
    await office.book({ day: WEDNESDAY, start: at(9) });
    expect((await office.open()).reminder).toBe(moment(MONDAY, 8));
    await office.read(async ({ settings }) => {
      const current = await settings.read();
      await settings.save({ ...current, rules: { ...rules, changeNoticeMinutes: at(48) } });
    });
    await replan(office);
    expect((await office.open()).reminder).toBe(moment(LAST_FRIDAY, 8));
  });

  it("bloqueio na véspera, com o dia já aberto: o lembrete passa a valer para hoje", async () => {
    const office = await openOffice(NOW);
    await office.book(slot);
    office.at(moment(THURSDAY, 16));
    await office.read(({ blocks }) => blocks.add(keyed(block(LAST_FRIDAY))));
    await replan(office);
    expect((await office.open()).reminder).toBe(moment(THURSDAY, 8));
  });

  it("quem marcou nesse mesmo dia acabou de saber a hora: o lembrete cai", async () => {
    const office = await openOffice(moment(THURSDAY, 14));
    await office.book(slot);
    expect(await office.open()).toHaveProperty("reminder");
    await office.read(({ blocks }) => blocks.add(keyed(block(LAST_FRIDAY))));
    await replan(office);
    expect(await office.open()).toEqual({ booked: moment(THURSDAY, 14) });
  });

  it("expediente apagado por engano não perde lembrete nenhum", async () => {
    const office = await openOffice(NOW);
    await office.book(slot);
    const before = await office.open();
    await office.read(async ({ settings }) => {
      const current = await settings.read();
      await settings.save({ ...current, rules: { ...rules, weekHours: Array.from({ length: 7 }, () => []) } });
    });
    await replan(office);
    expect(await office.open()).toEqual(before);
  });
});
