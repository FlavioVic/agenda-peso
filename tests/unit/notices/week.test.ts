import { describe, expect, it } from "vitest";
import { dispatchOutbox, markNotice, notices, prepareMessage } from "@/application/notices";
import type { AppointmentRecord } from "@/application/ports";
import type { PatientNoticeKind } from "@/domain/notices/types";
import { openingOn } from "@/domain/scheduling/openings";
import { addDays, addMinutes, instantOf, slotAt } from "@/domain/scheduling/time";
import type { Block, Instant, Slot } from "@/domain/scheduling/types";
import { openOffice } from "./office";
import { at, block, holiday, LAST_FRIDAY, moment, MONDAY, rules } from "./sample";

/** Sorteio com semente (mulberry32): a mesma semana sai igual em toda execução. */
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

const STARTS = [8, 9, 10, 11, 13.5, 14.5, 15.5, 16.5].map((hour) => hour * 60);
const FIRST_DAY = "2027-02-19";

interface Message {
  to: string;
  kind: PatientNoticeKind;
  at: Instant;
  start: Instant;
}

/** Quarenta consultas em cinco dias. O nutricionista abre Avisos três vezes por dia de atendimento e manda o que vence. */
async function runWeek(seed: number, blocks: Block[]) {
  const random = createRandom(seed);
  const office = await openOffice(moment(FIRST_DAY, 0), { blocks });
  const calendar = { rules, blocks };
  const visits = new Map<string, AppointmentRecord>();
  const changed = new Set<string>();
  const dues: { due: Instant; start: Instant }[] = [];
  const messages: Message[] = [];
  const events: { at: Instant; run: () => Promise<unknown> }[] = [];

  const noteReminder = async (visit: AppointmentRecord) => {
    const open = await office.read(({ notices: queue }) => queue.findOpen(visit.id, "reminder"));
    if (open) dues.push({ due: open.dueAt, start: instantOf(visit) });
  };
  const bookedAt = (slot: Slot): Instant => {
    const earliest = Date.parse(moment(FIRST_DAY, 0));
    const latest = Date.parse(instantOf(slot)) - at(24) * 60_000;
    // Metade marca nos três últimos dias possíveis, que é onde a conta do lembrete aperta.
    const from = random() < 0.5 ? Math.max(earliest, latest - 3 * at(24) * 60_000) : earliest;
    return new Date(from + random() * (latest - from)).toISOString();
  };

  const days = Array.from({ length: 5 }, (_, index) => addDays(MONDAY, index));
  days.forEach((day) =>
    STARTS.forEach((start) => {
      const name = `Pessoa ${visits.size + events.length}`;
      const when = bookedAt({ day, start });
      const kind = random() < 0.4 ? "return" : "first";
      events.push({
        at: when,
        run: async () => {
          const visit = await office.book({ day, start }, { name, kind });
          visits.set(name, visit);
          await noteReminder(visit);
        },
      });
      const fate = random();
      if (fate > 0.2) return;
      const deadline = Date.parse(instantOf({ day, start })) - at(24) * 60_000;
      const later = new Date(Date.parse(when) + random() * (deadline - Date.parse(when))).toISOString();
      events.push({
        at: later,
        run: async () => {
          changed.add(name);
          const visit = visits.get(name)!;
          if (fate < 0.1) return office.setStatus(visit, "cancelled", "patient");
          return noteReminder(await office.move(visit, { day: addDays(day, 7), start }));
        },
      });
    }),
  );

  for (let day = FIRST_DAY; day <= addDays(MONDAY, 13); day = addDays(day, 1)) {
    if (openingOn(calendar, day) === null) continue;
    for (const minutes of [at(7, 40), at(13), at(17, 5)]) {
      const now = instantOf({ day, start: minutes });
      events.push({
        at: now,
        run: async () => {
          for (const { id, kind, urgency, appointment } of await notices(office.deps)()) {
            if (urgency === "later") continue;
            const prepared = await prepareMessage(office.deps)(appointment.id, kind);
            if (!prepared.ok) throw new Error(`${kind} estava na fila e não valia mais`);
            expect(prepared.value.noticeId).toBe(id);
            await markNotice(office.deps)(id, "sent");
            messages.push({ to: appointment.patient.name, kind, at: now, start: instantOf(appointment) });
          }
        },
      });
    }
  }

  for (const event of events.sort((a, b) => a.at.localeCompare(b.at))) {
    office.at(event.at);
    await event.run();
  }
  return { office, calendar, dues, messages, changed, people: [...visits.keys()] };
}

function groupBy<Item>(items: Item[], key: (item: Item) => string): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
}

describe.each([
  ["comum", []],
  ["com a sexta anterior feriado", [holiday(LAST_FRIDAY)]],
  ["com quinta e sexta anteriores bloqueadas", [block("2027-03-11", { toDay: LAST_FRIDAY })]],
])("uma semana %s com 40 consultas", (_, blocks) => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])("sorteio %i", async (seed) => {
    const { calendar, dues, messages, changed, people } = await runWeek(seed, blocks);
    expect(people).toHaveLength(40);
    expect(dues.length).toBeGreaterThan(20);

    for (const { due, start } of dues) {
      expect(openingOn(calendar, slotAt(due).day), `${due} é dia fechado`).not.toBeNull();
      expect(due <= addMinutes(start, -rules.changeNoticeMinutes - at(12))).toBe(true);
    }
    for (const { kind, at: sentAt, start } of messages) {
      if (kind === "reminder") expect(sentAt <= addMinutes(start, -rules.changeNoticeMinutes - at(12))).toBe(true);
    }

    for (const [person, received] of groupBy(messages, ({ to }) => to)) {
      const story = `${person}: ${received.map(({ kind, at: sentAt }) => `${kind} ${sentAt}`).join(", ")}`;
      // Cancelar é um fato novo, e conta à parte. Fora ele, cada hora marcada rende no máximo dois avisos.
      for (const about of groupBy(received, ({ start }) => start).values())
        expect(about.filter(({ kind }) => kind !== "cancelled").length, story).toBeLessThanOrEqual(2);
      if (changed.has(person)) continue;
      expect(received.length, story).toBeLessThanOrEqual(2);
      expect(received.map(({ kind }) => kind).join(), story).toMatch(/^(booked|reminder|booked,reminder)$/);
      expect(groupBy(received, ({ at: sentAt }) => slotAt(sentAt).day).size, story).toBe(received.length);
    }
    // E ninguém fica sem nenhum.
    expect(new Set(messages.map(({ to }) => to)).size).toBe(40);
  });
});

it("se ninguém aperta nada, nenhum paciente recebe nada: só saem e-mails ao nutricionista", async () => {
  const office = await openOffice(moment(MONDAY, 9));
  const visit = await office.book({ day: "2027-03-16", start: at(16) });
  await office.book({ day: "2027-03-25", start: at(9) });
  for (let hour = 0; hour < 24 * 14; hour++) {
    office.at(addMinutes(moment(MONDAY, 9), hour * 60));
    await dispatchOutbox(office.deps);
    await notices(office.deps)();
  }
  expect(office.sentMail).toHaveLength(1);
  const waiting = await office.read(({ notices: queue }) => queue.openForPatients());
  expect(waiting.map(({ kind, status, attempts }) => `${kind} ${status} ${attempts}`).sort()).toEqual([
    "booked pending 0",
    "booked pending 0",
    "reminder pending 0",
  ]);
  expect(await office.read(({ tokens }) => tokens.active(visit.id, office.deps.clock.now()))).toEqual([]);
});
