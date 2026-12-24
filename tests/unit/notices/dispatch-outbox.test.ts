import { describe, expect, it } from "vitest";
import { dispatchOutbox } from "@/application/notices";
import type { Mailer } from "@/application/ports";
import { addMinutes } from "@/domain/scheduling/time";
import type { Instant } from "@/domain/scheduling/types";
import { openOffice } from "./office";
import { at, moment, MONDAY, TUESDAY } from "./sample";

const NOW = moment(MONDAY, 9);
const tomorrow = { day: TUESDAY, start: at(16, 30) };
const NOTHING = { sent: 0, postponed: 0, failed: 0, dismissed: 0 };

const broken: Mailer = {
  send: async () => {
    throw new Error("servidor fora do ar");
  },
};

describe("e-mail ao nutricionista", () => {
  it("sai uma vez por mudança, com a hora e o endereço, sem nome, telefone ou tipo de consulta", async () => {
    const office = await openOffice(NOW);
    const visit = await office.book(tomorrow, { name: "Zuleica Quaresma" });
    expect(await dispatchOutbox(office.deps)).toEqual({ ...NOTHING, sent: 1 });
    expect(await dispatchOutbox(office.deps)).toEqual(NOTHING);
    const [mail] = office.sentMail;
    expect(mail!.subject).toBe("Nova consulta: terça, 16 de março, 16h30");
    expect(mail!.text).toContain(`https://exemplo.test/painel/consultas/${visit.id}`);
    expect(JSON.stringify(mail)).not.toMatch(/Zuleica|Quaresma|9000|\/c#|nutri|anamnese|primeira|retorno/i);
  });

  it("conta o que aconteceu: marcou, remarcou, cancelou", async () => {
    const office = await openOffice(NOW);
    const visit = await office.book(tomorrow);
    await dispatchOutbox(office.deps);
    const moved = await office.move(visit, { day: TUESDAY, start: at(17) });
    await dispatchOutbox(office.deps);
    await office.setStatus(moved, "cancelled", "patient");
    await dispatchOutbox(office.deps);
    expect(office.sentMail.map(({ subject }) => subject)).toEqual([
      "Nova consulta: terça, 16 de março, 16h30",
      "Consulta mudou para terça, 16 de março, 17h",
      "Consulta cancelada: terça, 16 de março, 17h",
    ]);
  });

  it("servidor fora do ar: espera cada vez mais, tenta 5 vezes e para", async () => {
    const office = await openOffice(NOW);
    await office.book(tomorrow);
    const deps = { ...office.deps, mailer: broken };
    const errors: unknown[] = [];
    let now: Instant = NOW;
    for (const wait of [1, 5, 30, 120]) {
      expect(await dispatchOutbox(deps, (error) => errors.push(error))).toEqual({ ...NOTHING, postponed: 1 });
      office.at(addMinutes(now, wait - 1));
      expect(await dispatchOutbox(deps)).toEqual(NOTHING);
      now = addMinutes(now, wait);
      office.at(now);
    }
    expect(await dispatchOutbox(deps, (error) => errors.push(error))).toEqual({ ...NOTHING, failed: 1 });
    expect(errors).toHaveLength(5);
    office.at(addMinutes(now, 600));
    expect(await dispatchOutbox(office.deps)).toEqual(NOTHING);
  });

  it("voltou no meio do caminho: envia e encerra", async () => {
    const office = await openOffice(NOW);
    await office.book(tomorrow);
    await dispatchOutbox({ ...office.deps, mailer: broken });
    office.at(addMinutes(NOW, 1));
    expect(await dispatchOutbox(office.deps)).toEqual({ ...NOTHING, sent: 1 });
  });

  it("despachante que caiu com o aviso na mão: outro pega depois da reserva, e não para sempre", async () => {
    const office = await openOffice(NOW);
    await office.book(tomorrow);
    let now: Instant = NOW;
    for (let crash = 0; crash < 5; crash++) {
      const leaseUntil = addMinutes(now, 15);
      const taken = await office.read(({ notices }) =>
        notices.claim({ kinds: ["near_change"], now, leaseUntil, limit: 5 }),
      );
      expect(taken).toHaveLength(1);
      expect(await dispatchOutbox(office.deps)).toEqual(NOTHING);
      now = leaseUntil;
      office.at(now);
    }
    expect(await dispatchOutbox(office.deps)).toEqual({ ...NOTHING, failed: 1 });
    expect(office.sentMail).toEqual([]);
  });

  it("notícia de consulta que já terminou não interessa mais", async () => {
    const office = await openOffice(NOW);
    await office.book(tomorrow);
    office.at(moment(TUESDAY, 17, 30));
    expect(await dispatchOutbox(office.deps)).toEqual({ ...NOTHING, dismissed: 1 });
    expect(office.sentMail).toEqual([]);
  });
});
