import { beforeEach, describe, expect, it } from "vitest";
import type { StaffGateway } from "@/application/contracts";
import { InvalidRequest } from "@/application/shared/request";
import { addDays } from "@/domain/scheduling/time";
import { book, NOBODY, staffBooking, tokenIn, valueOf } from "../steps";
import { at, MONDAY, type OpenWorld, type World } from "../world";

const TEXT = "Feijão todo dia no almoço\n\n- Lanche das 16h na mochila";
const ITEMS = ["Feijão todo dia no almoço", "Lanche das 16h na mochila"];
const RIGHT = "0001";

export function agreementCases(open: OpenWorld) {
  let world: World;
  let staff: StaffGateway;
  let visit: Awaited<ReturnType<typeof book>>;
  beforeEach(async () => {
    world = await open();
    staff = (await world.staff()).gateway;
    visit = await book(world);
  });

  const agree = async (text = TEXT, revision = 0) =>
    valueOf(await staff.saveAgreement(visit.id, { text, revision })).revision;
  const linkInMessage = async () => {
    const { text } = valueOf(await staff.prepareMessage(visit.id, "agreed"));
    return tokenIn(/http\S+/.exec(text)![0]);
  };

  it("antes da hora e com quem faltou, não há o que combinar", async () => {
    const input = { text: TEXT, revision: 0 };
    expect(await staff.saveAgreement(visit.id, input)).toEqual({ ok: false, error: "stale" });
    world.clock.setTo(MONDAY, at(11));
    valueOf(await staff.setStatus(visit.id, "no_show"));
    expect(await staff.saveAgreement(visit.id, input)).toEqual({ ok: false, error: "stale" });
    await expect(staff.saveAgreement(NOBODY, input)).rejects.toBeInstanceOf(InvalidRequest);
  });

  it("dois aparelhos não se sobrescrevem, e repetir o mesmo texto não é outro", async () => {
    world.clock.setTo(MONDAY, at(10, 30));
    expect(await agree()).toBe(1);
    expect(await agree()).toBe(1);
    expect(await staff.saveAgreement(visit.id, { text: "Outro", revision: 0 })).toEqual({
      ok: false,
      error: "conflict",
    });
    expect((await staff.visit(visit.id))!.agreement).toEqual({
      text: TEXT,
      revision: 1,
      savedAt: world.clock.now(),
    });
    const tooLong = { text: "a".repeat(1_001), revision: 1 };
    await expect(staff.saveAgreement(visit.id, tooLong)).rejects.toBeInstanceOf(InvalidRequest);
  });

  it("o link diz que existe, e só os 4 números dizem o quê", async () => {
    world.clock.setTo(MONDAY, at(11));
    expect(await visit.gateway.appointment()).toMatchObject({ agreement: null });
    await agree();
    // Quem marcou estava liberado para responder até a hora da consulta. Para isto, digita.
    expect(await visit.gateway.appointment()).toMatchObject({ agreement: { items: null } });
    expect(await visit.gateway.unlockAnswers("9999")).toEqual({ ok: false, error: "wrong" });
    expect(await visit.gateway.appointment()).toMatchObject({ agreement: { items: null } });
    valueOf(await visit.gateway.unlockAnswers(RIGHT));
    expect(await visit.gateway.appointment()).toMatchObject({ agreement: { items: ITEMS } });
    // As respostas continuam fechadas: liberar depois da consulta não as abre de novo.
    expect(await visit.gateway.intake()).toEqual({ ok: false, error: "closed" });
  });

  it("some para quem faltou, e apagar o texto apaga da página", async () => {
    world.clock.setTo(MONDAY, at(11));
    await agree();
    valueOf(await visit.gateway.unlockAnswers(RIGHT));
    valueOf(await staff.setStatus(visit.id, "no_show"));
    expect(await visit.gateway.appointment()).toMatchObject({ agreement: null });
    valueOf(await staff.setStatus(visit.id, "confirmed"));
    expect(await visit.gateway.appointment()).toMatchObject({ agreement: { items: ITEMS } });
    await agree("", 1);
    expect(await visit.gateway.appointment()).toMatchObject({ agreement: null });
  });

  it("outra consulta da mesma pessoa não mostra", async () => {
    world.clock.setTo(MONDAY, at(11));
    await agree();
    const other = await book(world, { day: addDays(MONDAY, 2) }, "celular de outra pessoa");
    expect(other.appointment.agreement).toBeNull();
    expect(await other.gateway.appointment()).toMatchObject({ agreement: null });
  });

  describe("quanto tempo dura", () => {
    it("o link que valia sete dias passa a valer noventa, com o aparelho liberado", async () => {
      world.clock.setTo(MONDAY, at(11));
      await agree();
      valueOf(await visit.gateway.unlockAnswers(RIGHT));
      world.clock.setTo(addDays(MONDAY, 90), at(10));
      expect(await visit.gateway.appointment()).toMatchObject({ agreement: { items: ITEMS } });
      world.clock.setTo(addDays(MONDAY, 90), at(12));
      expect(await visit.gateway.appointment()).toBeNull();
    });

    it("o que já tinha vencido não volta; o da mensagem abre", async () => {
      world.clock.setTo(addDays(MONDAY, 10), at(9));
      await agree();
      expect(await visit.gateway.appointment()).toBeNull();
      const token = await linkInMessage();
      const { link } = await visit.session.read();
      expect(token).not.toBe(link);
      const found = await world.read(async ({ tokens }) =>
        tokens.find(await world.deps.tokens.hash(token), world.clock.now()),
      );
      expect(found).toMatchObject({ use: "link", appointmentId: visit.id });
    });
  });

  it("a mensagem não diz o que foi combinado, e dizer que a pessoa veio não a tira da fila", async () => {
    world.clock.setTo(MONDAY, at(10, 30));
    await agree();
    const { text } = valueOf(await staff.prepareMessage(visit.id, "agreed"));
    for (const item of ITEMS) expect(text).not.toContain(item);
    valueOf(await staff.sendNow(visit.id, "agreed"));
    valueOf(await staff.setStatus(visit.id, "completed"));
    expect((await staff.notices()).map(({ kind }) => kind)).toEqual(["agreed"]);
    valueOf(await staff.setStatus(visit.id, "confirmed"));
    world.clock.setTo(MONDAY, at(11));
    valueOf(await staff.setStatus(visit.id, "no_show"));
    expect((await staff.notices()).map(({ kind }) => kind)).toEqual(["missed"]);
  });

  it("no retorno, aparece o da consulta anterior; na ficha, em cada consulta", async () => {
    world.clock.setTo(MONDAY, at(11));
    await agree();
    valueOf(await staff.setStatus(visit.id, "completed"));
    const { patient } = (await staff.visit(visit.id))!.appointment;
    const slot = { day: addDays(MONDAY, 1), start: at(15), kind: "return" as const };
    const next = valueOf(await staff.createAppointment(staffBooking({ ...slot, patient: { id: patient.id } })));
    expect((await staff.visit(next.id))!.previous).toMatchObject({ agreement: ITEMS, note: null });
    expect((await staff.patient(patient.id))!.visits).toMatchObject([{ agreement: ITEMS, note: null }]);
  });
}
