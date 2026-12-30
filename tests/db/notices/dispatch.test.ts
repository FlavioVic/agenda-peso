import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { announce, dispatchOutbox, markNotice, prepareMessage } from "@/application/notices";
import type { Dependencies, Mailer } from "@/application/ports";
import { addMinutes, instantOf } from "@/domain/scheduling/time";
import { createUnitOfWork } from "@/infrastructure/postgres";
import { tokenService } from "@/infrastructure/security/token-service";
import { cipher, prepareTestDatabase } from "../repositories/database";
import { bookTomorrow } from "./book";

const NOW = instantOf({ day: "2027-03-15", start: 9 * 60 });

const database = prepareTestDatabase();
const clock = { now: () => NOW };
const ids = { next: randomUUID };
const links: Dependencies["links"] = {
  privateLink: (token) => `https://exemplo.test/c#${token}`,
  bookReturn: "https://exemplo.test/marcar/retorno",
  connector: null,
  staffVisit: (id) => `https://exemplo.test/painel/consultas/${id}`,
  calendar: async () => "",
  intakePdf: async () => "",
};

it("dois despachantes ao mesmo tempo mandam 200 avisos, cada um uma vez só", { timeout: 60_000 }, async () => {
  const { professionalId, unitOfWork } = await database.createPractice();
  for (let index = 0; index < 200; index++) await bookTomorrow({ unitOfWork, now: NOW, start: index * 7 });

  const sent: { by: number; text: string }[] = [];
  const dispatchers = [1, 2].map((by) => {
    const mailer: Mailer = {
      send: async ({ text }) => {
        await new Promise((resolve) => setTimeout(resolve, Math.random() * 4));
        sent.push({ by, text });
      },
    };
    // Cada um com a própria conexão, como dois processos.
    const own = createUnitOfWork(database.open({ max: 2 }), { professionalId, cipher });
    return dispatchOutbox({ unitOfWork: own, clock, mailer, links });
  });
  const outcomes = await Promise.all(dispatchers);

  expect(outcomes[0]!.sent + outcomes[1]!.sent).toBe(200);
  for (const { sent: share } of outcomes) expect(share).toBeGreaterThan(20);
  expect(new Set(sent.map(({ text }) => text)).size).toBe(200);
  const rows = await database.owner`
    select status, attempts, count(*)::int as total from outbox
    where professional_id = ${professionalId} and kind = 'near_change' group by status, attempts
  `;
  expect([...rows]).toEqual([{ status: "sent", attempts: 1, total: 200 }]);
});

it("se a mudança na agenda se desfaz, o aviso some junto", async () => {
  const { professionalId, unitOfWork } = await database.createPractice();
  const visit = await bookTomorrow({ unitOfWork, now: NOW, start: 600 });
  const crash = unitOfWork.changeAgenda(async (repositories) => {
    await repositories.appointments.setStatus(visit.id, "cancelled", { by: "patient", at: NOW });
    const appointment = (await repositories.appointments.find(visit.id))!;
    await announce(repositories, { clock, ids }, { type: "cancelled", by: "patient", appointment });
    throw new Error("o servidor caiu");
  });
  await expect(crash).rejects.toThrow("o servidor caiu");
  const rows = await database.owner`
    select kind, status from outbox where professional_id = ${professionalId} order by kind
  `;
  expect([...rows]).toEqual([
    { kind: "booked", status: "pending" },
    { kind: "near_change", status: "pending" },
  ]);
});

it("dois toques em Avisar ao mesmo tempo dão um aviso, e nada da mensagem fica no banco", async () => {
  const { professionalId, unitOfWork } = await database.createPractice();
  const visit = await bookTomorrow({ unitOfWork, now: NOW, start: 600, name: "Zuleica Quaresma" });
  const prepare = prepareMessage({ unitOfWork, clock, ids, links, tokens: tokenService });
  const results = await Promise.all([prepare(visit.id, "link"), prepare(visit.id, "link")]);
  const noticeIds = results.map((result) => (result.ok ? result.value.noticeId : result.error));
  expect(new Set(noticeIds).size).toBe(1);

  const token = /#([\w-]{43})/.exec(results[0]!.ok ? results[0]!.value.text : "")![1]!;
  const rows = await database.owner`select * from outbox where professional_id = ${professionalId}`;
  const stored = JSON.stringify([...rows]);
  for (const secret of ["Zuleica", "Quaresma", visit.patient.phone, token, "wa.me"])
    expect(stored).not.toContain(secret);
  expect(rows).toHaveLength(3);
});

it("a reserva vencida volta para a fila, e a que ainda vale não", async () => {
  const { unitOfWork } = await database.createPractice();
  await bookTomorrow({ unitOfWork, now: NOW, start: 600 });
  const claim = (now: string) =>
    unitOfWork.run(({ notices }) =>
      notices.claim({ kinds: ["near_change"], now, leaseUntil: addMinutes(now, 15), limit: 5 }),
    );
  expect(await claim(NOW)).toHaveLength(1);
  expect(await claim(addMinutes(NOW, 14))).toHaveLength(0);
  expect(await claim(addMinutes(NOW, 15))).toMatchObject([{ attempts: 2 }]);
});

it("id escrito à mão no endereço não derruba: o aviso e a consulta só não existem", async () => {
  const { unitOfWork } = await database.createPractice();
  const deps = { unitOfWork, clock, ids, links, tokens: tokenService };
  expect(await prepareMessage(deps)("nada", "booked")).toMatchObject({ ok: false, error: "not_found" });
  await expect(markNotice(deps)("nada", "sent")).resolves.toBeUndefined();
});
