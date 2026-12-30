import { beforeEach, describe, expect, it } from "vitest";
import { findLink, issueLink, adjustLinks, revokeLinks } from "@/application/access/links";
import { answersLocked, carryUnlock, checkLastDigits, grantUnlock, isUnlocked } from "@/application/access/unlock";
import type { AppointmentRecord, Repositories } from "@/application/ports";
import { instantOf } from "@/domain/scheduling/time";
import { book, patient } from "../memory/contract/samples";
import { bookVisit, createWorld, HOUR, MINUTE, type World } from "./world";

let world: World;
let visit: AppointmentRecord;
const run = <T>(work: (repositories: Repositories) => Promise<T>) => world.deps.unitOfWork.run(work);
const issue = (createdBy: "booking" | "professional" | "notice" = "booking", appointment = visit) =>
  run((repositories) => issueLink(repositories, world.deps, appointment, createdBy));
const opens = async (token: string | null) =>
  (await run((repositories) => findLink(repositories, world.deps, token))) !== null;

beforeEach(async () => {
  world = await createWorld();
  visit = await run(bookVisit);
});

describe("link privado", () => {
  it("guarda só o hash", async () => {
    const { token, hash } = await issue();
    const stored = await run(({ tokens }) => tokens.active(visit.id, world.clock.now()));
    expect(stored.map((row) => row.hash)).toEqual([hash]);
    expect(JSON.stringify(stored)).not.toContain(token);
  });

  it("abre até 168 h depois do fim da consulta (S07)", async () => {
    const { token } = await issue();
    const end = Date.parse(instantOf({ day: visit.day, start: visit.end }));
    world.clock.set(new Date(end + 168 * HOUR - MINUTE).toISOString());
    expect(await opens(token)).toBe(true);
    world.clock.set(new Date(end + 168 * HOUR).toISOString());
    expect(await opens(token)).toBe(false);
  });

  it("remarcar leva junto o prazo do link e o do aparelho liberado", async () => {
    const link = await issue();
    const unlock = await run((repositories) =>
      grantUnlock(repositories, world.deps, visit, { hash: link.hash, createdBy: "booking" }),
    );
    const later = { ...visit, day: "2027-03-22" };
    await run((repositories) => adjustLinks(repositories, world.deps, later));
    world.clock.set(instantOf({ day: later.day, start: later.start - 1 }));
    expect(await run((repositories) => isUnlocked(repositories, world.deps, link, unlock.token))).toBe(true);
    world.clock.set(instantOf({ day: later.day, start: later.start }));
    expect(await run((repositories) => isUnlocked(repositories, world.deps, link, unlock.token))).toBe(false);
    world.clock.set(instantOf({ day: "2027-03-29", start: later.end - 1 }));
    expect(await opens(link.token)).toBe(true);
  });

  it("link vencido não volta quando a consulta muda de dia", async () => {
    const { token } = await issue();
    world.clock.set(instantOf({ day: "2027-04-01", start: 0 }));
    await run((repositories) => adjustLinks(repositories, world.deps, { ...visit, day: "2027-04-10" }));
    expect(await opens(token)).toBe(false);
  });

  it("nem quando outro link da mesma consulta ainda vale", async () => {
    const move = (day: string) => run((repositories) => adjustLinks(repositories, world.deps, { ...visit, day }));
    const grant = (link: { hash: string }, day: string) =>
      run((repositories) =>
        grantUnlock(repositories, world.deps, { ...visit, day }, { hash: link.hash, createdBy: "booking" }),
      );
    const lost = await issue();
    const lostUnlock = await grant(lost, visit.day);

    // Faltou, o link morreu em sete dias, e meses depois a consulta foi remarcada duas vezes.
    world.clock.set(instantOf({ day: "2027-06-01", start: 0 }));
    await move("2027-06-10");
    const renewed = await issue("notice", { ...visit, day: "2027-06-10" });
    const renewedUnlock = await grant(renewed, "2027-06-10");
    await move("2027-06-11");

    expect([await opens(lost.token), await opens(renewed.token)]).toEqual([false, true]);
    const unlocked = (link: { hash: string }, token: string) =>
      run((repositories) => isUnlocked(repositories, world.deps, link, token));
    expect([await unlocked(lost, lostUnlock.token), await unlocked(renewed, renewedUnlock.token)]).toEqual([
      false,
      true,
    ]);
  });

  it("aparelho liberado que fechou na hora da consulta não reabre, mesmo com o link ainda valendo", async () => {
    const link = await issue();
    const grant = (day: string) =>
      run((repositories) =>
        grantUnlock(repositories, world.deps, { ...visit, day }, { hash: link.hash, createdBy: "booking" }),
      );
    const borrowed = await grant(visit.day);
    world.clock.set(instantOf({ day: visit.day, start: visit.end }));
    const own = await grant("2027-03-20");
    await run((repositories) => adjustLinks(repositories, world.deps, { ...visit, day: "2027-03-22" }));
    const unlocked = ({ token }: { token: string }) =>
      run((repositories) => isUnlocked(repositories, world.deps, link, token));
    expect([await opens(link.token), await unlocked(borrowed), await unlocked(own)]).toEqual([true, false, true]);
  });

  it("aviso soma link; no sexto, cai o mais velho criado por aviso, nunca o de quem marcou (S08)", async () => {
    const booked = await issue("booking");
    const notices = [];
    for (let count = 0; count < 5; count++) {
      world.clock.advance(MINUTE);
      notices.push(await issue("notice"));
    }
    expect(await opens(booked.token)).toBe(true);
    expect(await Promise.all(notices.map(({ token }) => opens(token)))).toEqual([false, true, true, true, true]);
  });

  it("sem aviso para derrubar, cai o mais velho de todos", async () => {
    const links = [];
    for (let count = 0; count < 6; count++) {
      world.clock.advance(MINUTE);
      links.push(await issue("professional"));
    }
    expect(await Promise.all(links.map(({ token }) => opens(token)))).toEqual([false, true, true, true, true, true]);
  });

  it("aparelho liberado não ocupa lugar de link", async () => {
    const booked = await issue();
    for (let count = 0; count < 6; count++) {
      await run((repositories) =>
        grantUnlock(repositories, world.deps, visit, { hash: booked.hash, createdBy: "booking" }),
      );
    }
    await issue("notice");
    expect(await opens(booked.token)).toBe(true);
  });

  it("cancelar derruba todos os links e aparelhos", async () => {
    const links = [await issue("booking"), await issue("notice")];
    const unlock = await run((repositories) =>
      grantUnlock(repositories, world.deps, visit, { hash: links[0]!.hash, createdBy: "booking" }),
    );
    await run((repositories) => revokeLinks(repositories, world.deps, visit.id));
    expect(await Promise.all(links.map(({ token }) => opens(token)))).toEqual([false, false]);
    expect(await run((repositories) => isUnlocked(repositories, world.deps, links[0]!, unlock.token))).toBe(false);
  });

  it("token errado, vazio ou de aparelho não abre consulta", async () => {
    const link = await issue();
    const unlock = await run((repositories) =>
      grantUnlock(repositories, world.deps, visit, { hash: link.hash, createdBy: "booking" }),
    );
    for (const token of [null, "", "x".repeat(43), link.hash, unlock.token]) expect(await opens(token)).toBe(false);
  });
});

describe("aparelho liberado (S11)", () => {
  const unlocked = (link: { hash: string }, token: string | null) =>
    run((repositories) => isUnlocked(repositories, world.deps, link, token));

  it("vale só com o segredo dele e só para o link que o liberou", async () => {
    const [link, other] = [await issue(), await issue("notice")];
    const { token } = await run((repositories) =>
      grantUnlock(repositories, world.deps, visit, { hash: link.hash, createdBy: "booking" }),
    );
    expect(await unlocked(link, token)).toBe(true);
    expect(await unlocked(link, null)).toBe(false);
    expect(await unlocked(other, token)).toBe(false);
    expect(await unlocked(link, link.token)).toBe(false);
  });

  it("continua liberado ao abrir o link do lembrete da mesma consulta, e só dela", async () => {
    const [link, reminder] = [await issue(), await issue("notice")];
    const { token } = await run((repositories) =>
      grantUnlock(repositories, world.deps, visit, { hash: link.hash, createdBy: "booking" }),
    );
    const other = await run(async (repositories) => {
      const { id } = await book(repositories, { start: 800, end: 860 }, patient("Caio Reis", "11900000002"));
      return (await repositories.appointments.find(id))!;
    });
    const foreign = await issue("booking", other);
    const carry = (appointment: AppointmentRecord, hash: string, held: string | null) =>
      run((repositories) => carryUnlock(repositories, world.deps, appointment, { hash, createdBy: "notice" }, held));
    const carried = await carry(visit, reminder.hash, token);
    expect(await unlocked(reminder, carried!.token)).toBe(true);
    expect(await carry(visit, reminder.hash, null)).toBeNull();
    expect(await carry(other, foreign.hash, token)).toBeNull();
  });
});

describe("os 4 últimos números (S12)", () => {
  const phone = "11900004321";
  const check = (link: { hash: string }, typed: string) => checkLastDigits(world.deps, link, phone, typed);
  const locked = async () =>
    answersLocked(world.deps, await run(({ tokens }) => tokens.active(visit.id, world.clock.now())));

  it("trava depois de 5 erros, até com o número certo, e abre em 15 min", async () => {
    const link = await issue();
    for (let error = 0; error < 5; error++) expect(await check(link, "0000")).toEqual({ ok: false, error: "wrong" });
    const retryAt = new Date(Date.parse(world.clock.now()) + 15 * MINUTE).toISOString();
    expect(await check(link, "4321")).toEqual({ ok: false, error: "locked", retryAt });
    world.clock.advance(15 * MINUTE);
    expect(await check(link, "4321")).toMatchObject({ ok: true });
  });

  it("com 15 erros somados trava de vez, sem hora para voltar, até o link ser trocado", async () => {
    const link = await issue();
    for (let round = 0; round < 3; round++) {
      expect(await locked()).toBe(false);
      for (let error = 0; error < 5; error++) await check(link, "0000");
      await check(link, "4321");
      world.clock.advance(15 * MINUTE);
    }
    expect(await check(link, "4321")).toEqual({ ok: false, error: "locked" });
    expect(await locked()).toBe(true);

    await run((repositories) => revokeLinks(repositories, world.deps, visit.id));
    const renewed = await issue("professional");
    expect(await locked()).toBe(false);
    expect(await check(renewed, "4321")).toMatchObject({ ok: true });
  });

  it("acertar não conta, nem apaga os erros anteriores", async () => {
    const link = await issue();
    for (let error = 0; error < 4; error++) await check(link, "0000");
    for (let time = 0; time < 10; time++) expect(await check(link, "4321")).toMatchObject({ ok: true });
    await check(link, "0000");
    expect(await check(link, "4321")).toMatchObject({ error: "locked" });
  });

  it("insistir durante a trava dos 5 não gasta os 15", async () => {
    const link = await issue();
    for (let error = 0; error < 25; error++) await check(link, "0000");
    expect(await locked()).toBe(false);
    world.clock.advance(15 * MINUTE);
    expect(await check(link, "4321")).toMatchObject({ ok: true });
  });

  it("erro em um link não trava o outro", async () => {
    const [link, other] = [await issue(), await issue("notice")];
    for (let error = 0; error < 6; error++) await check(link, "0000");
    expect(await check(other, "4321")).toMatchObject({ ok: true });
  });

  it.each(["", "321", "04321", "11900004321", " 4321"])("%j não vale como os 4 números", async (typed) => {
    expect(await check(await issue(), typed)).toMatchObject({ error: "wrong" });
  });
});
